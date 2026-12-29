# Motorcycle main bank

The [Highway Bureau, Ministry of Transportation and Communications](https://www.thb.gov.tw/News_Download.aspx?PageSize=50&n=82&page=1&sms=12823) lists 8 December 2026 as the update date for both entries. The [source records](../../data/moto-sources.json) pin NTM-00725 and NTM-00724 by URL and SHA-256. The Bureau's [open-use notice](https://www.thb.gov.tw/cp.aspx?n=439) applies subject to its exceptions. This pack contains the text and matching question illustrations from those PDFs. It excludes the agency identity graphics, video files and separately published scenario material.

## Build and verify

From the repository root, the first command downloads and checks the two PDFs, then writes the study bank, held records and images. The second rebuilds from the local cache and compares the output byte by byte.

```sh
uv run scripts/import/moto.py --fetch
uv run --offline scripts/import/moto.py --check
```

The Chinese file name refers to 804 questions. The printed sequences in **both** PDFs run from 1 through 808. The importer requires the number, key, three choice markers and presence of an illustration to agree across languages. It reconstructs split rows by table coordinates, checks the reading order against a second plain-text extraction, and keeps the starting page for each language. A row can continue onto the following page, including an illustration.

| Printed Chinese heading | Original numbers | Published pairs | Held |
| --- | --- | --- | --- |
| 正確觀念與態度 · p. 1 | 1–480 | 463 | 17 |
| 主動停讓文化 · p. 35 | 481–572 | 92 | 0 |
| 安全駕駛能力 · p. 44 | 573–808 | 228 | 8 |
| Total | 1–808 | 783 | 25 |

## Review decisions

- A visual comparison of all 148 illustrated pairs found matching subjects. The English edition generally preserved the artwork's aspect ratio better. Each of the 141 released illustrations is a direct rendering of its English PDF image region on white, preserving transparency masks. Both languages use the same file. Of these items, 120 display a neutral prompt because the original item consisted of an illustration and three options.
- The importer checks for duplicate questions in each language using the prompt, ordered options and embedded graphic together. For example, items 710 and 717 share the same words but display different speed limits. Both are retained.
- PDF spacing, wrapped hyphens, duplicated punctuation and choice markers are normalized. In specific inline sentences a clause following choice 3 applies to all three choices. The importer moves that clause into the prompt after a blank and checks its exact text. For example, the handlebar reference in English item 2 applies to every width. Choice order and answer positions are unchanged.
- All 808 answer positions matched. A targeted comparison of quantities, units, boundary wording and negative prompts still identified 25 pairs for further review. Their original IDs, reasons and pages are in the [hold list](../../data/moto-holds.json). Several concern whether a threshold includes equality. These are product review decisions. The Bureau has not withdrawn these rows.
- The checks do not certify every translation, confirm legal currency, or establish the exact mix of a live exam. When either source changes, revisit the section boundaries, shared sentence endings, image pairs and hold list before accepting a new edition.
