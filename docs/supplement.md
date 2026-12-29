# Motorcycle scenarios and hazard video references

Official source check on 29 December 2026 · [Main source survey](survey.md#what-the-source-files-actually-contain) · [Importer](../scripts/import/supplement.py)

The offline practice bank includes 119 of the 120 illustrated motorcycle questions. Another 136 questions require videos. The reference file contains the printed questions, answer positions and official links. The [video importer](video-import.md) verifies and packages the corresponding MP4s separately for [offline timed exams](../README.md#timed-mock-exams). These inventories alone cannot establish the exact live test pool.

## Published material

Source and attribution · 交通部公路局 (Taiwan Highway Bureau), [motorcycle catalog](https://www.thb.gov.tw/News_Download.aspx?PageSize=50&n=82&page=1&sms=12823), [car catalog](https://www.thb.gov.tw/News_Download.aspx?n=284&sms=12823) and [site reuse notice](https://www.thb.gov.tw/cp.aspx?n=439). The preview extracts the embedded scenario illustrations and reorganizes the publisher's wording into structured questions. No agency endorsement is implied. Check special restrictions again before adding external media.

| Material | Chinese PDF | English PDF | Contents |
| --- | --- | --- | --- |
| Motorcycle scenarios · first layout | NTM-00366 pp. 1–60 | NTM-00067 pp. 1–60 | S0001–S0060, printed numbers 1–60 |
| Motorcycle scenarios · second layout | NTM-00366 pp. 61–120 | NTM-00087 pp. 1–60 | S0061–S0120, printed numbers 1–60 |
| Car hazard references | TC-00565 | TC-00564 | 10 references to clips 202601–202610 |
| Motorcycle hazard references | NTM-00714 | NTM-00713 | 126 references to clips 4142–4267 |

The [scenario source registry](../data/scenario-sources.json) and [video source registry](../data/video-sources.json) record direct PDF URLs, catalog dates, SHA-256 hashes and language counts. Dates refer to the catalog entries. Reuse the combined Chinese file once to avoid counting the split downloads twice.

## Reproduce the import

Run from the repository root with Python 3.11 or later, uv and curl. The first command downloads missing pinned PDFs into `.cache/supplement/` and compares the regenerated output byte for byte with the checked-in records and artwork. The second regenerates those files locally using only the cached PDFs once dependencies are installed.

```sh
uv run scripts/import/supplement.py --fetch --check
uv run --offline scripts/import/supplement.py
```

For a source update, stage a fresh download separately, inspect the publisher's changes, then update the source pins and matching cached files together. Review any changed mappings or answers before releasing another edition.

## Validation and boundaries

- [Scenario data](../data/scenario.json) carries the original printed number and per-language PDF page. The key in the first layout precedes the question. The second layout prints a separate answer label. English page 34 of that layout positions it above the options. The importer locates it independently, requires all three numbered choices in order and compares Chinese and English keys.
- Each unit uses the Chinese PDF's embedded JPEG drawing. The importer compares both drawings at 120 × 90 pixels and rejects a summed mean absolute RGB difference of five or greater on the 0–255 channel scale. This check catches misalignment between the two editions while allowing compression differences. The two layers at section two, page 18 use the topmost drawing. S0048 and S0049 deliberately share one scene. They ask about turn permission and the roadside mirror respectively.
- [Video references](../data/video-references.json) are keyed by licence and printed number. The importer joins question text that runs onto a second page, retains the starting page and checks that every clip number is inside its own PDF link annotation. Both language editions must agree on number, key, clip ID and destination URL. The split English motorcycle question 004 and car question 09 retain all three options in printed order.
- [S0082](../data/scenario-holds.json), printed number 22 in the second layout, is held for review. The keyed choice includes exactly half a metre in NTM-00366 p. 82. NTM-00087 p. 22 requires more than half a metre. The importer still verifies the original key and artwork. The study and mock pools exclude this pair.
- All 120 scenario keys and 136 video keys aligned in this snapshot. These structural comparisons do not certify translation accuracy, clip playback, rights to distribute a clip or eligibility on the learner's exam date. The 808 main motorcycle items plus 120 scenarios and 126 video references still total 1,054 candidates. Do not discard four arbitrary questions to match the historical 1,050 launch count.
