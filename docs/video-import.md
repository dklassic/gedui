# Hazard video assets for offline practice

Checked 29 December 2026. All 136 clips come from public download links in the Highway Bureau, Ministry of Transportation and Communications, Taiwan, [car](https://www.thb.gov.tw/News_Download.aspx?n=284&sms=12823) and [motorcycle](https://www.thb.gov.tw/News_Download.aspx?PageSize=50&n=82&page=1&sms=12823) video-question PDFs.

| Exam | Official documents | Question numbers | Clip IDs |
| --- | --- | --- | --- |
| Car | TC-00565 and TC-00564 | 1–10 | 202601–202610 |
| Motorcycle | NTM-00714 and NTM-00713 | 1–126 | 4142–4267 |

The [question importer](supplement.md) checks that each bilingual pair shares an answer position, clip ID and link. The [video references](../data/video-references.json) preserve the publisher's link for each row. The [file manifest](../data/video-files.json) joins those records by clip ID and records SHA-256, byte length, duration in seconds, dimensions and codecs. The MP4s stay outside version control in `.cache/videos/`. The local preview uses the original bytes without re-encoding, trimming or overlays.

| Exam | File bytes across all IDs | Distinct digests | Bytes counting each digest once | Clip duration |
| --- | ---: | ---: | ---: | --- |
| Car | 70,731,536 | 10 | 70,731,536 | 30 seconds |
| Motorcycle | 634,155,914 | 109 | 547,986,777 | 6.06–21.02 seconds |
| Total | 704,887,450 | 119 | 618,718,313 | |

Some questions use the same footage with different choices. For example, IDs 4147 and 4148 have the same Chinese prompt and identical MP4 bytes but different correct answer positions. Keep each question keyed to its own ordered choices. Use a digest to detect repeated footage. All clips have H.264 video and AAC audio. The widths and heights in the manifest describe encoded frames. Motorcycle items 4243–4250 use 640 × 480 frames with 4:3 non-square pixels. Browsers display those as approximately 853 × 480. Preserve the player’s intrinsic display aspect ratio.

## Prepare the cache

Run these commands from the project root. Use Node.js with the project's pinned Playwright dependency and install `ffmpeg` and `ffprobe` on the command path.

```sh
npm ci
npx playwright install chromium
node scripts/import/videos.mjs --fetch
```

The [importer](../scripts/import/videos.mjs) checks existing files locally. For missing or corrupt entries, it opens up to three public share pages at once, closes the visible preview and clicks Download. It checks the suggested filename against the printed clip number, allowing the spaces in the official car filenames. It verifies the digest and container, then decodes all frames and audio with FFmpeg before replacing a file. A failed download leaves existing files intact. Repeating the command resumes from verified files.

To verify the whole cache offline, run the following command. This uses no browser and makes no network requests.

```sh
node scripts/import/videos.mjs --check
```

For a browser compatibility pass, install both Playwright engines and run the extra check. It plays each local clip as a muted, inline blob and seeks near the end. Requests are fulfilled from the local cache in an isolated page. The check compares browser dimensions and duration with the verified media, accounting for non-square pixels. A successful run covers the installed engines on this machine. It cannot certify every hardware decoder.

```sh
npx playwright install chromium webkit
node scripts/import/videos.mjs --check --browsers
```

If a public link changes, check the [pinned source documents](../data/video-sources.json) against the current catalogs first. The PDFs also give the Bureau's [car folder](https://reurl.cc/zQj3Ge) and [motorcycle folder](https://reurl.cc/M4zqRm). An unmodified file from the matching folder can be stored locally as `.cache/videos/<clip>.mp4` and checked against the manifest. The normal fetch and check commands do not rewrite accepted metadata. The maintainer option `--write` generates the manifest for an independently reviewed source edition. It still rejects changes to pinned file digests.

## Scope of use

Both sets of published instructions invite video downloads. The Bureau's [government website open-use notice](https://www.thb.gov.tw/cp.aspx?n=439) describes attribution, special exceptions for some audiovisual works, and limits regarding third parties, personal data and agency marks. No additional download restriction was found in the four question documents. The local study cache does not establish public redistribution clearance for third-party footage. Keep the source links with the material and check applicable terms before distributing a hosted copy. This is an independent study tool. Viewing these clips cannot fulfill official registration or training requirements.
