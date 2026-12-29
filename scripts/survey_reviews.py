# /// script
# requires-python = ">=3.11"
# dependencies = ["google-play-scraper==1.4.0"]
# ///
"""Recheck the public Taiwan review samples. No reviews are written to disk."""

import argparse
import json
from dataclasses import dataclass
from datetime import datetime
from urllib.request import urlopen
from zoneinfo import ZoneInfo

from google_play_scraper import Sort, reviews


TAIPEI = ZoneInfo("Asia/Taipei")
PACKAGES = {
    "earlier": "driverlicecne2.cugi.com.driverlicecne2",
    "later": "com.cugi.driverlicensetw3",
}
TERMS = [("廣告",), ("留言", "討論", "評論"), ("錯題",), ("收藏",), ("更新",), ("閃退",)]


@dataclass(frozen=True)
class Review:
    key: str
    day: str
    version: str
    text: str
    reply: str = ""


def apple():
    for page in range(1, 11):
        url = (f"https://itunes.apple.com/tw/rss/customerreviews/page={page}/"
               "id=1018150472/sortby=mostrecent/json")
        with urlopen(url, timeout=20) as response:
            entries = json.load(response)["feed"].get("entry", [])
        for item in entries:
            stamp = datetime.fromisoformat(item["updated"]["label"])
            yield Review(
                item["id"]["label"], stamp.astimezone(TAIPEI).date().isoformat(),
                item["im:version"]["label"],
                item["title"]["label"] + " " + item["content"]["label"],
            )


def android(package, lang, limit):
    entries, _ = reviews(
        package, lang=lang, country="tw", sort=Sort.NEWEST, count=limit
    )
    if not entries:
        raise RuntimeError(f"No Play review data returned for {package} ({lang})")
    for item in entries:
        # The library returns a naive datetime in the system time zone.
        yield Review(
            item["reviewId"], item["at"].astimezone(TAIPEI).date().isoformat(),
            item["reviewCreatedVersion"] or "unknown", item["content"] or "",
            item["replyContent"] or "",
        )


def summarize(label, rows):
    if not rows:
        print(label, "no records in window")
        return
    days = [r.day for r in rows]
    counts = [sum(any(t in r.text for t in group) for r in rows) for group in TERMS]
    print(label, min(days), max(days), len(rows), *counts, sep="\t")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ids", nargs="*", help="Optional review IDs or 8+ character prefixes to inspect locally")
    args = parser.parse_args()
    if any(len(prefix) < 8 for prefix in args.ids):
        parser.error("Please supply at least eight characters per ID")

    samples = {"Apple TW": list(apple())}
    for lang in ("zh_TW", "en"):
        for name, package in PACKAGES.items():
            limit = 500 if (name, lang) == ("earlier", "zh_TW") else 100
            samples[f"Play {name} {lang}"] = list(android(package, lang, limit))

    print("Sample", "First", "Last", "Reviews", *("/".join(g) for g in TERMS), sep="\t")
    unique = {}
    for name, rows in samples.items():
        distinct = {r.key: r for r in rows}
        summarize(name, list(distinct.values()))
        if name == "Apple TW":
            summarize("Apple 2026 subset", [r for r in distinct.values() if r.day.startswith("2026")])
            print("Apple 2.33.11 mentioning 閃退", sum(
                r.version == "2.33.11" and "閃退" in r.text for r in distinct.values()
            ))
        unique.update(distinct)
    print("Distinct IDs across all samples", len(unique))
    for prefix in args.ids:
        matches = [r for r in unique.values() if r.key.startswith(prefix)]
        if len(matches) != 1:
            print(prefix, len(matches), "matches in current samples")
            continue
        row = matches[0]
        print(prefix, row.day, row.version, row.text)
        if row.reply:
            print("Developer reply", row.reply)


if __name__ == "__main__":
    main()
