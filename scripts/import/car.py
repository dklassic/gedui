# /// script
# requires-python = ">=3.11"
# dependencies = ["pymupdf==1.26.5"]
# ///
"""Rebuild the bilingual THB car bank from pinned TC-00579 and TC-00578.

    uv run scripts/import/car.py --fetch
    uv run scripts/import/car.py --check

Only --fetch accesses the network. PDF inputs stay in .cache/car/. Official
publication details, links and file hashes live in data/car-sources.json.
This importer targets those specific layouts, including their continuation
rows, section breaks and illustrations. Review any new edition before use.
Published by the Highway Bureau, MOTC, Taiwan. See car-notes.md for the official
catalog, attribution, reuse terms and normalization decisions.
"""

import argparse
import bisect
from collections import defaultdict
from dataclasses import dataclass
import hashlib
import json
from pathlib import Path
import re
import urllib.request

import pymupdf as pdf

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache/car"
DATA = ROOT / "data"
SOURCES = json.loads((DATA / "car-sources.json").read_text(encoding="utf-8"))
# Obtained independently using PDFKit. One byte per key in printed order.
KEYS_SHA256 = "dbdca054e7d879232999d9ef2f766ea60bc8701c1f4653fdb00f8a08cf43ec4a"

# The keys match in both editions, but these items are unsafe to treat as
# equivalent. Keep them out of the paired pack until individually reviewed.
HOLD = {
    17: "Option 2 uses 12 years in Chinese and 5 years in English.",
    62: "English adds drugs to the alcohol prompt and omits the lifetime restriction in option 1.",
    87: "Chinese includes age six in the prompt. English says under six.",
    88: "The Chinese prompt includes the selected age. English says under.",
    136: "The two illustrations use different bicycle signs.",
    148: "Option 1 includes 15 km/h in Chinese. English says below 15 km/h.",
    178: "Option 2 includes ten years in Chinese. English says over ten years.",
    190: "The English prompt additionally covers Article 33 control regulations.",
    240: "The key specifies plate suspension in Chinese and a vehicle violation record in English.",
    244: "The English key adds three demerit points for failure to yield without an accident.",
    258: "The English prompt includes suspension. Chinese specifies revocation with a lifetime ban.",
    284: "Chinese includes half a turn. English says more than half a turn.",
    325: "Chinese includes one month. English says more than one month.",
    355: "The ten-year inspection threshold is inclusive only in Chinese.",
    378: "Chinese includes six months. English says more than six months.",
    503: "Options 1 and 3 describe different offences or penalties.",
    505: "Only Chinese specifies a U-turn across a crosswalk. Option 3 describes different offences.",
    506: "The English key adds a NT$900 fine absent from the Chinese option.",
    538: "The keyed lane signal differs in arrow direction and colour.",
    569: "The two prompts and alternative penalty choices differ.",
    720: "The key describes yellow lines in Chinese and white lines in English.",
    747: "Different officer gestures are shown and the keyed traffic directions differ.",
    792: "The prohibition includes the stated count only in Chinese.",
    839: "The minimum passing distances are inclusive only in Chinese.",
    1035: "Option 1 includes 3.5 tons in Chinese. English says under 3.5 tons.",
}
REPEATS = {163: 143, 508: 465, 658: 273}

# In these printed rows, common sentence text follows all three choices.
# Put it around a visible blank rather than attaching it to the last choice.
SENTENCE_ENDINGS = {
    "zh": {94, 95, 365, 366, 370, 375, 376, 379, 381, 390, 651, 684, 813, 819,
           820, 822, 825, 877, 881, 933, 942, 943, 950, 957, 1030, 1040, 1050,
           1067, 1069, 1080},
    "en": {94, 95, 365, 366, 370, 376, 379, 381, 390, 684, 813, 822, 881,
           933, 942, 943, 957, 1050, 1069, 1080},
}
GROUPED = {183, 184, 185, 233, 523, 723, 1004}
HEADINGS = ("新版汽車", "架構", "禁止不當", "分類", "AUTOMOBILE", "▸", "SECTION",
            "Section", "No. Ans", "▎", "題號")
MARKERS = re.compile(r"[（(]\s*([１-３1-3])\s*[）)]")


@dataclass
class Row:
    page: int
    key: int
    parts: list[str]
    images: list[dict]


def source(record, fetch):
    cache = CACHE / f"{record['id']}.pdf"
    if fetch:
        with urllib.request.urlopen(record["url"], timeout=45) as response:
            content = response.read()
    elif cache.is_file():
        content = cache.read_bytes()
    else:
        raise SystemExit(f"Missing {cache}. Run uv run scripts/import/car.py --fetch")
    if hashlib.sha256(content).hexdigest() != record["sha256"]:
        raise SystemExit(f"{record['id']} has changed. Review the new source before importing.")
    if fetch:
        CACHE.mkdir(parents=True, exist_ok=True)
        cache.write_bytes(content)
    return pdf.open(stream=content, filetype="pdf")


def rows(doc, language, expected):
    bank = {}
    # Word-generated tables have split cells and merged text spans. Group by
    # the long horizontal rules instead of guessing rows from line lengths.
    for page in doc:
        cuts = sorted({(r.y0 + r.y1) / 2 for drawing in page.get_drawings()
                       if (r := drawing["rect"]).width > 220 and r.height < 1.3})
        cells = defaultdict(list)
        art = defaultdict(list)
        for block in page.get_text("dict", flags=pdf.TEXTFLAGS_TEXT)["blocks"]:
            for line in block["lines"]:
                _, y, _, bottom = line["bbox"]
                middle = (y + bottom) / 2
                text = "".join(span["text"] for span in line["spans"]).strip()
                if text and 50 < middle < 790:
                    cells[bisect.bisect(cuts, middle)].append(text)
        for image in page.get_image_info(xrefs=True):
            _, y, _, bottom = image["bbox"]
            art[bisect.bisect(cuts, (y + bottom) / 2)].append(image)

        page_no = page.number + 1
        for index, lines in sorted(cells.items()):
            text = " ".join(lines)
            match = re.fullmatch(r"(\d{1,4})\s*\(([123])\)\s*(.*)", text)
            if match:
                number, key, body = match.groups()
                if int(number) != len(bank) + 1:
                    raise ValueError(f"{language} p.{page_no} unexpected item {number}")
                bank[int(number)] = Row(page_no, int(key), [body], art.pop(index, []))
            elif text.startswith(HEADINGS):
                continue
            elif index == {"zh": 2, "en": 3}[language] and bank:
                bank[len(bank)].parts.append(text)
            else:
                raise ValueError(f"{language} p.{page_no} unexpected text {text[:45]}")
        if art:
            raise ValueError(f"{language} p.{page_no} unattached illustration")
    if len(bank) != expected or sum(len(r.images) for r in bank.values()) != 206:
        raise ValueError(f"Unexpected inventory in {language}")
    if hashlib.sha256(bytes(r.key for r in bank.values())).hexdigest() != KEYS_SHA256:
        raise ValueError(f"Unexpected answer column in {language}")
    return bank


def localized(row, language, number):
    text = " ".join(row.parts).replace("\x82", "")
    if language == "zh":
        # Remove soft column wraps, preserving spaces between Latin words.
        text = re.sub(r"(?<![A-Za-z0-9])\s+|\s+(?![A-Za-z0-9])", "", text)
    else:
        text = re.sub(r"\s+", " ", text).replace("- ", "-")
        if number in {272, 274, 275, 276, 277}:
            text = re.sub(r"^[1-5]\. ", "", text)
        if row.images:
            text = re.sub(r"^\[(?:Refer to image\])?\s*", "", text)
    parts = MARKERS.split(text)
    if [int(x) for x in parts[1::2]] != [1, 2, 3]:
        raise ValueError(f"{language} #{number} invalid markers")
    question, *choices = [x.strip() for x in parts[::2]]
    if number in SENTENCE_ENDINGS[language]:
        delimiter = "。" if language == "zh" else "."
        answer, _, tail = choices[2].partition(delimiter)
        if not tail.strip():
            raise ValueError(f"{language} #{number} missing shared sentence ending")
        choices[2] = answer + delimiter
        question += ("＿＿" if language == "zh" else " ____ ") + tail.strip()

    if len(row.images) == 3:
        if number == 184:
            # These labels are printed before the prompt in both PDFs.
            question = re.sub(r"^(?:圖1圖2圖3|Figure 1 Figure 2 Figure 3)\s*", "", question)
        else:
            if any(c.strip("。 .") for c in choices):
                raise ValueError(f"{language} #{number} expected picture choices")
            choices = [f"圖 {i}" if language == "zh" else f"Figure {i}" for i in range(1, 4)]
    if not question and row.images:
        question = ("圖中所示的意義為何？" if language == "zh"
                    else "What does this illustration indicate?")
    if not question or not all(choices) or len(set(choices)) != 3:
        raise ValueError(f"{language} #{number} incomplete question")
    if re.search(r"[\x00-\x1f\x7f-\x9f\ufffd]", text):
        raise ValueError(f"{language} #{number} invalid character")
    return {"q": question, "choices": choices, "page": row.page}


def illustration(doc, images):
    """Extract the original signs. Compose grouped signs in printed order."""
    pixmaps = [pdf.Pixmap(doc, image["xref"]) for image in images]
    if len(pixmaps) == 1 and not pixmaps[0].alpha:
        return pixmaps[0].tobytes("png")
    with pdf.open() as output:
        if len(pixmaps) == 1:
            # White paper behind transparent cutouts in both colour schemes.
            pix = pixmaps[0]
            page = output.new_page(width=pix.width, height=pix.height)
            page.insert_image(page.rect, pixmap=pix)
        else:
            # Number from left to right, independently of user interface locale.
            page = output.new_page(width=450, height=162)
            for i, pix in enumerate(pixmaps):
                left = i * 150
                page.insert_image(pdf.Rect(left + 8, 6, left + 142, 124), pixmap=pix)
                page.insert_text((left + 68, 152), str(i + 1), fontsize=24, fontname="hebo")
        return page.get_pixmap().tobytes("png")


def encode(obj):
    return (json.dumps(obj, separators=(",", ":"), ensure_ascii=False) + "\n").encode()


def build(zh, en):
    docs = {"zh": zh, "en": en}
    bank = {s["language"]: rows(docs[s["language"]], s["language"], s["count"])
            for s in SOURCES}
    if bank["zh"].keys() != bank["en"].keys():
        raise ValueError("Mismatched item numbers")
    outputs, questions, held, seen = {}, [], [], {}
    for number, left in bank["zh"].items():
        right = bank["en"][number]
        count = len(left.images)
        expected = {3} if number in GROUPED else {0, 1}
        if left.key != right.key or count not in expected or len(right.images) != count:
            raise ValueError(f"Key or illustration mismatch at #{number}")
        item = {"id": f"C{number:04d}", "no": number, "key": left.key,
                "zh": localized(left, "zh", number), "en": localized(right, "en", number)}
        # Compare the art used by the app. The English PDF sometimes embeds
        # a smaller copy of a sign (e.g. 273 and 658).
        signature = (left.key, item["zh"]["q"], tuple(item["zh"]["choices"]),
                     item["en"]["q"], tuple(item["en"]["choices"]),
                     tuple(image["digest"] for image in left.images))
        prior = seen.get(signature)
        if prior != REPEATS.get(number):
            raise ValueError(f"Review changed duplicate mapping at #{number}")
        seen.setdefault(signature, number)
        if number in HOLD or prior:
            reason = f"Exact bilingual repeat of C{prior:04d}." if prior else HOLD[number]
            held.append({"id": item["id"], "reason": reason,
                         "zh_page": left.page, "en_page": right.page})
            continue
        if left.images:
            path = f"car/{number:04d}.png"
            item["image"] = path
            outputs[path] = illustration(zh, left.images)
        questions.append(item)
    if (len(questions), len(held), len(outputs)) != (1062, 28, 189):
        raise ValueError("Unexpected car inventory")
    outputs["car.json"] = encode(questions)
    outputs["car-holds.json"] = (json.dumps(held, indent=2, ensure_ascii=False) + "\n").encode()
    return outputs


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="refresh the pinned PDF cache")
    parser.add_argument("--check", action="store_true", help="verify generated files without writing")
    args = parser.parse_args()
    records = {s["language"]: s for s in SOURCES}
    with source(records["zh"], args.fetch) as zh, source(records["en"], args.fetch) as en:
        files = build(zh, en)
    if args.check:
        for path, payload in files.items():
            if not (DATA / path).is_file() or (DATA / path).read_bytes() != payload:
                raise SystemExit(f"Missing or stale data/{path}")
        if any(f"car/{p.name}" not in files for p in (DATA / "car").glob("*.png")):
            raise SystemExit("Unexpected stale car illustration")
    else:
        (DATA / "car").mkdir(parents=True, exist_ok=True)
        for path, payload in files.items():
            (DATA / path).write_bytes(payload)
    print("Car · 1,090 bilingual rows · 25 held · 3 repeats · 1,062 included · 189 illustrations")


if __name__ == "__main__":
    main()
