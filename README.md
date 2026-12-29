# 雞駕久—台灣考駕照

<img src="crates/exam-web/static/icon-192.png" alt="雞駕久" width="80" align="right">

**GEDUI - Taiwan Driver License Mocking Test** · Named by [@rschiang](https://github.com/rschiang).

[Open GEDUI](https://gedui.chosenconcept.workers.dev/) · [Add to your home screen](https://gedui.chosenconcept.workers.dev/#install)

An independent offline web preview for the Taiwanese car and motorcycle written tests. Choose 汽車 or 機車 in the header. Study in Traditional Chinese or English. The browser keeps your answers, notes and bookmarks on this device.

[Implementation plan](docs/implementation-plan.md) · [Capability survey](docs/survey.md) · [Answer explanations](docs/answer-explanations.md) · [Store reviews](docs/store-reviews.md) · [Community discussions](docs/community-discussions.md)

[Deploy with Cloudflare Workers and R2](docs/cloudflare/README.md) · [GitHub Actions](https://github.com/dklassic/gedui/actions/workflows/ci.yml)

[Desktop home in Chinese](docs/design-audit/car-home-zh.png) · [Phone scenario in English](docs/design-audit/motorcycle-reading-en.png) · [Car exam](docs/design-audit/mock-car-zh.png) · [Motorcycle exam](docs/design-audit/mock-moto-en.png)

## Try the preview

Run the following commands in this repository. The build uses the checked-in bilingual records and artwork. Install Rust via rustup, Bash, Python 3.11+, Node.js 24 with npm, and FFmpeg including ffprobe. The toolchain file selects Rust 1.95.0. The full build fetches the official MP4s once and checks their integrity.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.114 --locked
npm ci
npx playwright install chromium webkit
npm run build:full
npm run preview
```

Open [the local preview](http://127.0.0.1:4173/). The offline app and study bank occupy about 17.7 MiB before browser overhead. Wait for **可離線使用 / Ready offline** before disconnecting. Serve `dist/` on localhost or over HTTPS with the correct Wasm MIME type. Opening the HTML as a local file will not work.

On a phone or tablet, open the HTTPS site and select **加入手機主畫面 / Add to your home screen** in the footer, **Settings & backup**, or the offline status dialog. The [local preview of the guide](http://127.0.0.1:4173/#install) covers Safari on iPhone and iPad and Chrome on Android. Open the new icon while online and wait for **Ready offline** there. For timed exams, download the videos for each licence in that same app.

The header and favicon use [mark.svg](crates/exam-web/static/mark.svg). After changing the artwork, run `npm run icons` to regenerate the home-screen PNGs before rebuilding.

- **Start practice** draws up to ten questions. Choose a different length, language, scope or recall mode in Custom set. Select a full answer row, change it if needed, then confirm. Mark a correct guess as unsure. It stays correct and becomes due on the next Taiwan calendar day.
- **Finish the bank** works across visits. It prioritizes fresh items in less-covered chapters, then items whose keys were revealed before any answer. Coverage measures unique answered revisions. Review shows first unaided accuracy separately.
- **Bank** supports bilingual search, full-width IDs, topic filters, reading, zoomable artwork and answer hiding. Common mix-ups includes three comparisons for each licence. Related questions use editorial pairings and wording overlap.
- **With explanations / 附詳解** in Bank or Custom practice covers all 1,964 study questions, including 119 motorcycle scenarios. Try [C0466 in Chinese](docs/design-audit/car-explanation-zh.png) or [S0055 in English](docs/design-audit/motorcycle-explanation-en.png). Check or reveal the answer to see why each choice succeeds or fails. Scored mock results include the same explanations. These AI-generated study notes work offline. Links to laws, official questions and supporting guidance open online. You can hide memory aids in Settings. See the [coverage and sources](docs/answer-explanations.md).
- **Source notes / 題庫提醒** in Bank or Custom practice finds 105 questions with translation issues, ambiguous answers, exceptions or safety cautions. GEDUI displays 33 corrected English translations and keeps the original scoring keys. Read the note after answering and open the source PDF to compare the wording.
- **Last look** combines current misses, saves and unsure answers. Include earlier, resolved mistakes if needed. It has a separate cursor and leaves grades and due dates unchanged.
- **Settings & backup** exports a local JSON file with answer events, bookmarks, private notes and exam receipts for both licences. Store it privately. Importing the same file twice does not duplicate records. Running exams, open practice sets, preferences and media stay on this device. Clearing browser data can erase local progress.

## Timed mock exams

Open [Mock exam](http://127.0.0.1:4173/#test), choose the licence in the header and select **下載離線影片 / Download videos**. The first app installation covers regular study. Video is a separate download per licence, so you can install just the pack you need. Wait for both the bank and the videos to finish before disconnecting. Install in the browser or home-screen app you will use offline.

| Licence | Rules effective | First questions | Remaining questions | Offline download |
| --- | --- | --- | --- | ---: |
| Passenger car | 30 June 2026 | 5 hazard videos | 45 other questions including collision speed | 67.5 MiB |
| Ordinary heavy motorcycle | 30 January 2026 | 10 hazard videos and 5 illustrated scenarios | 35 other questions | 522.6 MiB |

Both papers have **50 three-choice questions in 30 minutes**. Each correct answer earns two points. A score of 85 is required, so 43 correct answers pass. See [published rules, observed simulator behavior and local approximations](docs/exam-evidence.md) for how the remaining topics are selected. The optional planned date defaults to today in Taiwan. Earlier formats are unavailable.

1. Choose the question language and start. The timer begins after the selected videos and illustrations pass local checks. In both mocks, videos start muted and all three choices appear immediately. You can answer at any time. **Pause** stops the clip and **Reset** pauses it at the first frame. Neither control pauses the exam clock. If your browser blocks autoplay, tap **Play**. You can skip, flag and change answers before submission.
2. Use the answer grid to find blanks or flags. Leaving or closing the page keeps the deadline running. Reopen the app to resume or see the timed-out result. A conflicting tab must reload.
3. Submit to see the correct answers. Blanks earn zero. Submitted non-video answers update study progress once. Exam history keeps the last 30 attempts across licences and shows the five most recent scores per licence. A media failure leaves an interrupted, unscored attempt.
4. Remove a video pack under Mock exam to recover space. An interrupted download resumes from verified files. A missing or damaged required clip blocks the attempt until repaired. The video index also supports replay outside an exam.

The three-question walkthrough is ungraded. [Official practice](https://www.mvdis.gov.tw/m3-simulator-drv/), [motorcycle hazard education](https://hpt.thb.gov.tw/) and [booking](https://www.mvdis.gov.tw/m3-emv-trn/exm/locations) require a connection. Local practice provides no official credit.

## Official sources and scope

The [MIT licence](LICENSE) covers the original application code. The official question banks, artwork and video materials retain their respective source terms.

Checked 29 December 2026. Adapted from the Highway Bureau, Ministry of Transportation and Communications, Taiwan. The [open-use notice](https://www.thb.gov.tw/cp.aspx?n=439) describes the scope and exceptions. The preview preserves printed numbers, ordered choices, answer positions and source pages. It reformats the PDFs and supplies neutral prompts for some diagram-only questions. It does not imply government endorsement.

| Material | Published candidates | Offline | Held out | Import notes |
| --- | ---: | ---: | ---: | --- |
| [Car main bank](https://www.thb.gov.tw/News_Download.aspx?n=284&sms=12823) | 1,090 | 1,062 | 25 bilingual differences and 3 repeats | [Car](scripts/import/car-notes.md) |
| [Motorcycle main bank](https://www.thb.gov.tw/News_Download.aspx?PageSize=50&n=82&page=1&sms=12823) | 808 | 783 | 25 bilingual differences | [Motorcycle](scripts/import/moto-notes.md) |
| Motorcycle scenarios | 120 | 119 | 1 bilingual difference | [Two layouts](docs/supplement.md) |
| Car and motorcycle video items | 136 | 136 | 0 in the full build | [Offline video packs](docs/video-import.md) |

The preview includes **1,964 bilingual study questions with 449 illustrations** plus **136 bilingual video questions**. The 10 car and 126 motorcycle video questions use 119 distinct files. The local build stores each distinct file once (590.1 MiB). Keep the MP4s out of version control and check [usage terms](docs/video-import.md#scope-of-use) before any public redistribution. Every paired answer position was checked. Language review was targeted. Differences may remain. The [car](data/car-holds.json), [motorcycle main](data/moto-holds.json) and [scenario](data/scenario-holds.json) exclusions are decisions for this preview. No claim is made that the Bureau withdrew those questions or that these inventories equal the current exam pool.

## Build and verification

- [exam-core](crates/exam-core/src/lib.rs) owns selection, search, per-revision progress, review scheduling and similar wording. Its [mock module](crates/exam-core/src/mock.rs) draws and scores versioned papers. This Rust library has no browser dependency.
- [exam-data](crates/exam-data/src/main.rs) validates accepted records and media, computes learning revisions and builds a deterministic pack. A change to question text, choices, answer or artwork changes the revision. Moving pages alone preserves progress.
- [exam-web](crates/exam-web/src/lib.rs) mounts the Leptos shell and exposes the engine through Wasm. [Browser code](crates/exam-web/static/app.js) renders the screens, [exam controls](crates/exam-web/static/exam.js) manage recovery and receipts, [media handling](crates/exam-web/static/media.js) verifies the optional packs, [IndexedDB](crates/exam-web/static/storage.js) stores learner events and the [service worker](crates/exam-web/static/sw.js) checks each asset digest before activating an offline release. Close all tabs to activate a waiting update.
- Each importer pins exact PDFs by SHA-256. To independently check them, install `uv` and run the three commands below. The PDFs are cached in `.cache/`. Follow the linked import notes before accepting a new release.

```sh
uv run scripts/import/car.py --fetch --check
uv run scripts/import/moto.py --fetch --check
uv run scripts/import/supplement.py --fetch --check
python3 scripts/import/test_car.py
```

After the first full build, use `bash scripts/build-web.sh --require-media` to rebuild from the local cache. `npm run build` also supports a study-only build when the MP4s are absent. That build disables full exams for licences with incomplete video packs. Use `npm run build:full` to restore them. See [video verification](docs/video-import.md) for the file recovery procedure.

The browser suites run against the built preview on isolated local servers. They disconnect the servers for offline tests. The mock suite needs all 136 video entries and reports skips on a study-only build.

```sh
npm test
BROWSER=webkit node --test tests/*.test.mjs
node scripts/import/videos.mjs --check --browsers
```

The site follows EliseWait's Rust and Leptos structure and bilingual navigation. The Material-style interface uses light and dark surfaces, with a separate shadow for the main action, navigation and dialogs. Official diagrams and videos remain part of the questions.

On a phone, the bottom bar reserves space for larger labels and the device's safe area. Turn the phone sideways or unfold it to see illustrated questions beside their choices when space allows. Larger tablets show the exam answer sheet beside the paper. Browsers that report two side-by-side viewport segments also get a gutter for the hinge. Resizing preserves the selected answer, video position and running deadline.

[Layout tests](tests/layout.test.mjs) exercise touch, rotation, folding and 200% text. Chromium also emulates two 540-pixel displays with a 34-pixel hinge. [Offline exam tests](tests/mock.test.mjs) change widths mid-clip. These are browser simulations. Physical device testing remains a release check.
