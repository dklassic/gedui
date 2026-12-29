# /// script
# requires-python = ">=3.11"
# dependencies = ["pymupdf==2.3", "pillow==13.0.0"]
# ///
"""Import the Highway Bureau's motorcycle scenarios and both hazard inventories.

Source URLs and SHA-256 pins live in data/{scenario,video}-sources.json. Only
--fetch uses the network. A changed source or unknown layout fails the import
before any study records are published. See docs/supplement.md.
"""

import argparse
import hashlib
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import urlparse

import pymupdf
from PIL import Image, ImageChops, ImageStat

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
CACHE = ROOT / ".cache" / "supplement"
OPTION = re.compile(r"[（(]\s*([123])\s*[）)]")
SCENARIO_HOLDS = {
    "S0082": "The keyed passing distance includes half a metre in Chinese. English requires over half a metre.",
}


def require(test, message):
    if not test:
        raise ValueError(message)


def load_documents(fetch):
    documents = {}
    for name in ("scenario", "video"):
        sources = json.loads((DATA / f"{name}-sources.json").read_text("utf-8"))
        for source in sources:
            code = source["id"]
            path = CACHE / f"{code}.pdf"
            if not path.exists():
                if not fetch:
                    raise FileNotFoundError(f"{path} missing. Run with --fetch first.")
                require(urlparse(source["url"]).hostname == "ws.thb.gov.tw", code)
                raw = subprocess.check_output([
                    "curl", "--fail", "--silent", "--show-error", "--location",
                    "--proto", "=https", "--retry", "2", "--max-time", "120",
                    source["url"],
                ])
            else:
                raw = path.read_bytes()
            require(hashlib.sha256(raw).hexdigest() == source["sha256"],
                    f"{code} differs from its approved source. Review the new edition.")
            require(raw.startswith(b"%PDF-"), f"{code} is not a PDF")
            if not path.exists():
                CACHE.mkdir(parents=True, exist_ok=True)
                path.write_bytes(raw)
            documents[code] = pymupdf.open(path)
    return documents


def localized(text, language, page, context):
    """Keep published answer order. Remove layout wrapping, never infer a key."""
    if language == "zh":
        text = re.sub(r"\s+", "", text)
    else:
        text = " ".join(re.sub(r"-\s*\n\s*", "-", text).split())
    parts = OPTION.split(text)
    require(parts[1::2] == ["1", "2", "3"], f"{context} has ambiguous choices")
    question, *choices = (value.strip() for value in parts[::2])
    require(question and all(choices) and len(set(choices)) == 3,
            f"{context} has missing or repeated text")
    require("答案" not in text and "\ufffd" not in text, f"{context} extraction error")
    return {"q": question, "choices": choices, "page": page}


def scenario_page(page, section, language, expected):
    context = f"{page.parent.name} page {page.number + 1}"
    raw = page.get_text(sort=True).strip()
    if section == 0:
        header = re.match(r"【情境式題目】\s*(\d+)\s*[（(]\s*([123])\s*[）)]", raw)
        require(header, f"{context} missing header or key")
        key = int(header[2])
        body = raw[header.end():]
    else:
        header = re.match(r"(\d+)\.", raw)
        # The key on English p.34 sits beside the drawing, above the choices.
        require(header, f"{context} missing number")
        pattern = r"答案：\s*([123])"
        keys = re.findall(pattern, raw)
        require(len(keys) == 1, f"{context} missing or ambiguous key")
        key = int(keys[0])
        body = re.sub(pattern, "", raw[header.end():])
    require(int(header[1]) == expected, f"{context} printed number changed")

    # The second layout paints a full-page background and a shadow before
    # the actual illustration. Page 18 paints two layers at the same position.
    images = [b for b in page.get_text("dict")["blocks"] if b["type"] == 1]
    count = 1 if section == 0 else 4 if expected == 18 else 3
    require(len(images) == count, f"{context} unexpected illustration layers")
    artwork = images[-1]
    require(artwork["width"] >= 480 and artwork["height"] >= 200, context)
    item = localized(body, language, page.number + 1, context)
    return item, key, artwork


def thumbnail(block):
    with Image.open(BytesIO(block["image"])) as image:
        return image.convert("RGB").resize((120, 90))


def scenarios(docs):
    zh = docs["NTM-00366"]
    en = [docs["NTM-00067"], docs["NTM-00087"]]
    require(len(zh) == 120 and all(len(d) == 60 for d in en), "Scenario count changed")
    rows, held, assets = [], [], {}
    for i, page in enumerate(zh):
        section, position = divmod(i, 60)
        no = position + 1
        cn, key, artwork = scenario_page(page, section, "zh", no)
        eng, en_key, alternate = scenario_page(en[section][position], section, "en", no)
        code = f"S{i+1:04d}"
        require(key == en_key, f"{code} bilingual key mismatch")
        delta = ImageChops.difference(thumbnail(artwork), thumbnail(alternate))
        # The publisher used different compression for the same drawings.
        require(sum(ImageStat.Stat(delta).mean) < 5, f"{code} artwork differs")
        require(artwork["ext"] == "jpeg", f"{code} unexpected encoding")
        image = f"scenario/{i+1:04d}.jpg"
        # Verify every published illustration, including those held out of the app.
        assets[image] = artwork["image"]
        if code in SCENARIO_HOLDS:
            held.append({"id": code, "reason": SCENARIO_HOLDS[code],
                         "zh_page": cn["page"], "en_page": eng["page"]})
            continue
        rows.append({"id": code, "no": no, "key": key, "zh": cn, "en": eng, "image": image})
    require(len(held) == len(SCENARIO_HOLDS), "Unknown held scenario ID")
    return rows, held, assets


def video_table(document, licence, language):
    """Match every printed clip ID to the link annotation above the same text."""
    moto = licence == "moto"
    width = 3 if moto else 2
    start = re.compile(rf"^(?:危感-)?(\d{{{width}}})\s*\n\(?([123])\)?\s*\n", re.M)
    clip_number = re.compile(r"^(\d{4,6})\s*$", re.M)
    rows = []
    for page in document:
        context = f"{document.name} page {page.number+1}"
        text = page.get_text()
        if moto:
            header = r"影片編號\s*\n" if language == "zh" else r"Video\s+Number\s*\n"
            header_match = re.search(header, text)
            require(header_match, f"{context} missing header")
            text = text[header_match.end():]
        # Some numbered rows continue above the first numbered item of the
        # next page. Their clip numbers are printed on the initial page.
        parts = start.split(text)
        if rows:
            rows[-1]["text"] += "\n" + parts[0]
        links = [link for link in page.get_links()
                 if urlparse(link.get("uri", "")).hostname == "space2.thb.gov.tw"]
        require(len(parts) == 1 + 3 * len(links), f"{context} missing clip link")
        for idx, link in enumerate(links):
            no, key, body = parts[1+3*idx:4+3*idx]
            require(int(no) == len(rows)+1, f"{context} row sequence changed")
            ids = clip_number.findall(body)
            require(len(ids) == 1, f"{context} ambiguous clip ID")
            label = page.get_textbox(link["from"] + (-1, -3, 1, 3))
            require(ids[0] in label.split(), f"{context} misplaced annotation")
            require(link["uri"].startswith("https://"), f"{context} insecure clip link")
            rows.append({"no": int(no), "key": int(key), "clip": ids[0],
                         "url": link["uri"], "page": page.number+1,
                         "text": clip_number.sub("", body)})
    require(len(rows) == (126 if moto else 10), f"{licence} clip count changed")
    for field in ("clip", "url"):
        require(len({r[field] for r in rows}) == len(rows), f"Duplicate {field}")
    return rows


def videos(docs):
    result = []
    for licence, zh_code, en_code in (
        ("car", "TC-00565", "TC-00564"),
        ("moto", "NTM-00714", "NTM-00713"),
    ):
        cn = video_table(docs[zh_code], licence, "zh")
        en = video_table(docs[en_code], licence, "en")
        for z, e in zip(cn, en, strict=True):
            context = f"{licence} video {z['no']}"
            row = {"licence": licence}
            for field in ("no", "key", "clip", "url"):
                require(z[field] == e[field], f"{context} bilingual {field} mismatch")
                row[field] = z[field]
            for language, item in (("zh", z), ("en", e)):
                row[language] = localized(item["text"], language, item["page"], context)
            result.append(row)
    return result


def compact(rows):
    return (json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n").encode()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true", help="download missing pinned PDFs")
    parser.add_argument("--check", action="store_true", help="compare with generated files")
    args = parser.parse_args()
    docs = load_documents(args.fetch)
    rows, held, output = scenarios(docs)
    refs = videos(docs)
    output["scenario.json"] = compact(rows)
    output["scenario-holds.json"] = (json.dumps(held, indent=2, ensure_ascii=False) + "\n").encode()
    output["video-references.json"] = compact(refs)
    for relative, content in output.items():
        path = DATA / relative
        if args.check:
            require(path.is_file() and path.read_bytes() == content,
                    f"Missing or stale output {relative}")
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)
    print(f"Motorcycle scenarios · {len(rows)} included · {len(held)} held · {len(refs)} video references")


if __name__ == "__main__":
    main()
