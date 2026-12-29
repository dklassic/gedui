# /// script
# requires-python = ">=3.11"
# dependencies = ["pymupdf==1.26.5"]
# ///
"""Build the bilingual motorcycle *main* bank from two pinned THB PDFs.

    uv run scripts/import/moto.py --fetch
    uv run scripts/import/moto.py --check

Only --fetch downloads source PDFs. Offline rebuilds use .cache/moto.
Review any change to data/moto-sources.json before importing a new edition.
Catalog https://www.thb.gov.tw/News_Download.aspx?PageSize=50&n=82&page=1&sms=12823
Published by Taiwan's Highway Bureau, MOTC. Open data notice
https://www.thb.gov.tw/cp.aspx?n=439. See moto-notes.md for review decisions.
"""

import argparse
import hashlib
import json
import re
import urllib.request
from dataclasses import dataclass
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache" / "moto"
DATA = ROOT / "data"
SOURCES = json.loads((DATA / "moto-sources.json").read_text(encoding="utf-8"))

# Both members of a pair stay out pending review. The same printed key
# does not establish semantic equivalence of two prompts or their options.
DISPLACEMENT = "The Chinese 550 cc threshold is inclusive. English uses over 550 cc."
HELD = {
    28: "Choice 3 includes 14 injuries in Chinese but excludes 14 in English.",
    106: "The maximum values of the fine ranges are inclusive only in Chinese.",
    147: "The lower boundary of choice 3's range needs review across languages.",
    159: "The maximum curb weights are inclusive in Chinese. English uses under.",
    224: "Choice 3 locates the buckle behind the chin in Chinese and under it in English.",
    235: "Choice 3 includes the five-year boundary only in Chinese.",
    268: "Check the inclusion of the 40 km/h threshold in the two prompts.",
    285: "The 50 and 250 cc limits in choice 1 are inclusive only in Chinese.",
    293: "The Chinese transfer condition includes five years. English uses over five years.",
    338: "Choice 3 includes ten years only in Chinese.",
    341: "The English prompt asks for a document but the options are registration actions.",
    347: "The six-month threshold is inclusive in Chinese. English uses more than.",
    356: "The Chinese conditions include one intersection. English uses more than one.",
    357: "English excludes the stated intersection counts while Chinese includes them.",
    377: "The Chinese maximum speeds are inclusive. English uses below.",
    439: DISPLACEMENT,
    442: "Choice 1 includes two tracks in Chinese. English requires more than two.",
    652: "The Chinese maximum speeds are inclusive. English uses below.",
    674: "The Chinese minimum clearances are inclusive. English uses more than.",
    675: "The Chinese minimum clearances are inclusive. English uses more than.",
    712: DISPLACEMENT,
    713: DISPLACEMENT,
    734: DISPLACEMENT,
    735: DISPLACEMENT,
    736: DISPLACEMENT,
}

# The printed Chinese edition gives the topic headings on pp. 1, 35, 44.
SECTIONS = {
    1: ("attitude", "正確觀念與態度"),
    481: ("yield", "主動停讓文化"),
    573: ("safety", "安全駕駛能力"),
}

# In these inline multiple-choice sentences the clause after the third choice
# applies to all three. Place it in the prompt after a blank. Require an exact
# match so a changed edition cannot silently lose the end of a choice.
SUFFIXES = {
    "zh": {
        19: "症狀。",
        23: "以利協助案情釐清。",
        194: "為原則。",
        653: "。如有延長或縮短之必要時，應以標誌及附牌標示之。",
        656: "通行之道路。",
        658: "等之指示訊號。",
        679: "停車距離。",
        746: "之車輛駛往高速公路交流道。",
    },
    "en": {
        2: " beyond the outer edge of the handlebars.",
        23: " to assist in clarifying the case.",
        97: " will be imposed.",
        107: " imposed.",
        194: " old since manufacture.",
        280: " before retaking the test.",
        653: ". If there is any need to extend or shorten the restriction period, it must be clearly indicated with road markings, signs, or additional plates.",
        656: " to travel.",
        679: " the stopping distance.",
        746: " to freeway interchanges.",
    },
}


def require(test, message):
    if not test:
        raise ValueError(message)


def source_file(source, fetch):
    path = CACHE / (source["id"] + ".pdf")
    if fetch:
        with urllib.request.urlopen(source["url"], timeout=60) as response:
            data = response.read()
    elif path.is_file():
        data = path.read_bytes()
    else:
        raise SystemExit(f"Missing {path}. Run uv run scripts/import/moto.py --fetch")
    require(hashlib.sha256(data).hexdigest() == source["sha256"],
            f"Unexpected content for {path.name}. Review the edition before updating.")
    if fetch:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return path


@dataclass
class Row:
    no: int
    key: int
    page: int
    text: str
    art: bytes | None = None
    diagram_id: bytes | None = None


def verify_reading_order(document, rows, language):
    """Cross-check table coordinates against each PDF's plain text stream."""
    text = "".join("".join(page.get_text().split()) for page in document)
    # The Chinese PDF repeats these headings inside rows spanning two pages.
    text = re.sub(r"機車駕照筆試題庫115\.1—\d+—題號答案題目內容", "", text)
    start = 0
    for row in rows:
        expected = f"{row.no}{row.key}" + "".join(row.text.split())
        pos = text.find(expected, start)
        require(pos >= 0, f"Missing or reordered {language} text in #{row.no}")
        if language == "zh" and row.no in SECTIONS:
            require(SECTIONS[row.no][1] in text[start:pos], f"Check section at #{row.no}")
        start = pos + len(expected)
    require(start == len(text), f"Unparsed trailing text in {language}")


def parse(document, language):
    # Match the long horizontal line in the third column. The other two
    # columns have item number and key. These coordinates are edition-specific.
    zh = language == "zh"
    answer_x, text_x = (71, 101.54) if zh else (113, 141.86)
    rows = []
    for page in document:
        lines = sorted(
            r.y0 for d in page.get_drawings() if (r := d["rect"]).width > 315
            and r.height < 2 and abs(r.x0 - text_x) < 0.2
        )
        require(len(lines) >= 2, f"No table on page {page.number + 1}")
        words = page.get_text("words")
        images = page.get_image_info(hashes=True)
        mapped = 0
        for top, bottom in zip(lines, lines[1:]):
            cells = [[], [], []]
            for x, y, _, end, word, *_ in words:
                if top < (y + end) / 2 < bottom:
                    cells[(x >= answer_x) + (x >= text_x - 1)].append(word)
            num, key, text = (" ".join(c) for c in cells)
            # Repeated column titles and the Chinese edition's chapter bars.
            if num in ("題號", "No.") or (num and not num.isdigit() and not key and not text):
                continue
            if num:
                require(num == str(len(rows) + 1) and key in ("1", "2", "3"),
                        f"{language} p.{page.number+1} invalid number/key {num!r} {key!r}")
                rows.append(Row(int(num), int(key), page.number + 1, text))
            elif text:
                # A row split by a page boundary has empty number and key cells.
                require(rows and not key and top < 65, f"Unexpected fragment {text}")
                rows[-1].text += " " + text
            for image in images:
                box = pymupdf.Rect(image["bbox"])
                if top < (box.y0 + box.y1) / 2 < bottom:
                    require(rows and rows[-1].art is None, "Unexpected second diagram")
                    rows[-1].diagram_id = image["digest"]
                    # Render the published graphic on white, including PDF
                    # transparency masks. The raw RGB alone hides symbols.
                    rows[-1].art = page.get_pixmap(
                        clip=box, matrix=pymupdf.Matrix(3, 3), annots=False
                    ).tobytes("png")
                    mapped += 1
        require(mapped == len(images), f"Unmapped illustration on page {page.number + 1}")
    require(sum(r.art is not None for r in rows) == 148, "Check diagram count")
    verify_reading_order(document, rows, language)
    return rows


def content(row, language):
    zh = language == "zh"
    raw = row.text.replace(" ", "") if zh else re.sub(r"(?<=\w)- (?=\w)", "-", row.text)
    if zh:
        raw = raw.replace("((1)", "(1)").replace("(1))", "(1)").replace("(1)）", "(1)")
        raw = raw.replace("。。", "。")
    parts = re.split(r"[（(]([123])[)）]", raw)
    require(parts[1::2] == ["1", "2", "3"], f"Choice markers in {language} #{row.no}")
    q, *choices = (s.strip() for s in parts[::2])
    if not q and row.art:
        q = "請選出符合圖示的選項。" if zh else "Which option matches the illustration?"
    if suffix := SUFFIXES[language].get(row.no):
        require(choices[2].endswith(suffix), f"Check sentence ending #{row.no}")
        choices[2] = choices[2].removesuffix(suffix)
        q += ("___" if zh else " ___") + suffix
    require(q and all(choices) and len(set(choices)) == 3 and "\ufffd" not in raw,
            f"Check text in {language} #{row.no}")
    return {"q": q, "choices": choices, "page": row.page}


def build(fetch):
    banks = {}
    for src in SOURCES:
        with pymupdf.open(source_file(src, fetch)) as pdf:
            rows = parse(pdf, src["language"])
        require(len(rows) == src["count"], f"Count differs for {src['id']}")
        banks[src["language"]] = rows
    output = {}
    records, held = [], []
    seen = {}
    for zh, en in zip(banks["zh"], banks["en"], strict=True):
        n = zh.no
        require((n, zh.key, bool(zh.art)) == (en.no, en.key, bool(en.art)),
                f"Bilingual mismatch for #{n}")
        if n in SECTIONS:
            section = SECTIONS[n][0]
        item = {"id": f"M{n:04}", "no": n, "key": zh.key, "section": section,
                "zh": content(zh, "zh"), "en": content(en, "en")}
        if n in HELD:
            held.append({"id": item["id"], "reason": HELD[n],
                         "zh_page": zh.page, "en_page": en.page})
            continue
        # Repeated option lists for distinct signs are intentional. Compare
        # embedded graphics, independent of scaling and placement on a page.
        for lang, row in (("zh", zh), ("en", en)):
            text = (item[lang]["q"], *item[lang]["choices"])
            identity = (lang, text, row.diagram_id)
            if identity in seen:
                raise ValueError(f"Review duplicate {lang} rows #{seen[identity]} and #{n}")
            seen[identity] = n
        if en.art:
            # Use one rendering per item after visual pair comparison.
            item["image"] = f"moto/{n:04}.png"
            output[item["image"]] = en.art
        records.append(item)
    require((len(records), len(held), len(output)) == (783, 25, 141), "Check moto inventory")
    output["moto.json"] = (json.dumps(records, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
    output["moto-holds.json"] = (json.dumps(held, indent=2, ensure_ascii=False) + "\n").encode()
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="refresh pinned PDF cache")
    parser.add_argument("--check", action="store_true", help="verify committed bank without writing")
    args = parser.parse_args()
    output = build(args.fetch)
    for name, data in output.items():
        path = DATA / name
        if args.check:
            require(path.exists() and data == path.read_bytes(), f"Rebuild differs at {name}")
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    extra = {p.name for p in (DATA / "moto").glob("*.png") if f"moto/{p.name}" not in output}
    require(not extra, f"Unexpected images {sorted(extra)}")
    print(f"Motorcycle main bank: 808 bilingual pairs, {len(HELD)} held, "
          f"{808 - len(HELD)} available, {len(output)-2} images")


if __name__ == "__main__":
    main()
