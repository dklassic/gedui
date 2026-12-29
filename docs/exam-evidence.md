# Written test rules and local sampling

Checked 29 December 2026 in Taiwan · [Question sources](supplement.md) · [Video verification](video-import.md) · [Rust profiles](../crates/exam-core/src/mock.rs)

## Shared format

The [Taipei Motor Vehicles Office](https://tpcmv.thb.gov.tw/cp.aspx?n=9438) and [MVDIS practice simulator](https://www.mvdis.gov.tw/m3-simulator-drv/index) provide the timing and passing standard. Each mock has 50 three-option questions, 30 minutes, two points per correct answer and an 85-point pass mark. A blank earns zero. The smallest passing score is 86. The mock keeps the language, original order of options and edition fixed until the paper closes. The exam date is a Taiwan calendar date. A date before the applicable reform cannot start that profile.

## Passenger car

The [Highway Bureau announcement](https://www.thb.gov.tw/News_Content_table.aspx?n=12181&s=300189&sms=14672) and [Bureau explainer, page 19](https://ws.thb.gov.tw/001/Upload/436/ebook/ebook_158532/pdf/full.pdf#page=19) describe the 30 June 2026 reform. Questions are all multiple choice, five use hazard video, and the relationship between collision speed and fatality risk is required. The [published inventory](../scripts/import/car-notes.md) contains 1,090 main questions plus 10 video questions. The local main pool contains 1,062 after bilingual checks and duplicate removal.

The mock places five videos first as observed in MVDIS practice. It uses the published clips in full. The public practice player can use shorter cuts. Of the 45 remaining slots, the mock reserves C0316 for collision speed, one item about priority for pedestrians and one about yielding at junctions. It fills 42 more from the eligible main bank with equal probability and shuffles those 45 together. The exact topic weights and the item IDs used on live papers were unavailable. The reserved IDs and uniform draw are local choices.

## Ordinary heavy motorcycle

The [Highway Bureau announcement](https://www.thb.gov.tw/News_Content_table.aspx?n=12181&s=288181) and [reform FAQ, pages 4–6](https://ws.thb.gov.tw/Download.ashx?icon=.pdf&n=6ZmE5Lu2LeW4uOimi1FBLnBkZg%3D%3D&u=LzAwMS9VcGxvYWQvNDQwL3JlbGZpbGUvMTIzMzEvNDI5NS8zNzM3YTVkMS1hYTZlLTRkMjUtYWRkZC0yYjU2MGMyNDY4YjcucGRm#page=4) apply the new format to tests taken from 30 January 2026. The exam has **50 three-choice questions in 30 minutes**, including 10 hazard videos and five illustrated scenarios. Each answer is worth two points. The [official simulator](https://www.mvdis.gov.tw/m3-simulator-drv/index) gives a passing threshold of 85. With whole answers, 42 correct gives 84 and 43 gives 86.

The FAQ gives 24% for attitudes, 24% for yielding, 22% for safe driving and 30% for hazard perception. Scaling these shares to 50 gives 12, 12, 11 and 15. The first three counts are a **local sampling approximation**. The Chinese main bank uses those headings for questions 1–480, 481–572 and 573–808. In one simulator draw, 32 of 35 main questions matched a unique set of choices or prompt in the local Chinese bank. The matches spanned 14, 6 and 12 items respectively, with three unresolved. A PDF chapter alone cannot establish the examiner's classification or the exact mix of every paper.

### What the motorcycle simulator showed

In [MVDIS practice](https://www.mvdis.gov.tw/m3-simulator-drv/index), choose 中文, 筆試, then 機車類. On the ordinary heavy motorcycle paper, positions 1 and 10 were videos, 11 and 15 were scenarios, and 16–50 included signs and text. Numbered navigation permitted skipping and returning. The instructions allowed changing answers before submission.

The clock ran while a muted video waited for playback. The prompt appeared immediately and the choices appeared when playback ended. Selecting a choice advanced the question. Revisiting an answered clip reset the video while retaining the answer and visible choices. Revisiting a watched but unanswered clip hid the choices again. The [earlier hazard FAQ, questions 6–7](https://www.mvdis.gov.tw/files/m3/trn/hazardPerceptionQA.pdf#page=2) describes replay and seeking. Its old video count was superseded in 2026. These observations describe practice software. Test-centre controls may differ.

### Why the motorcycle download count is higher

The launch announcement listed 1,050 questions. The [December catalog](https://www.thb.gov.tw/News_Download.aspx?PageSize=50&n=82&page=1&sms=12823) yields 808 main questions, 120 distinct scenario records and 126 video references, or **1,054 candidates**. Despite the 804 in its filename, [NTM-00725, page 62](https://ws.thb.gov.tw/Download.ashx?icon=..pdf&n=5qmf6LuK6aeV54Wn562G6Kmm6aGM5bqrKOWFqOmDqDgwNOmhjCktMTE1MDIxOC5wZGY%3D&u=LzAwMS9VcGxvYWQvNDM2L3JlbGZpbGUvMTI4MjMvMjg5NzYwLzY0YjU0ODk2LWZlMDctNDZiNS1iNzVkLWY5ZmIxZGUwMTM1Zi5wZGY%3D#page=62) includes 805–806 on speed and 807–808 on emissions checks. Both languages reach 808. No official source checked identifies four items to delete. The [25 main-bank holds](../data/moto-holds.json) and [one scenario hold](../data/scenario-holds.json) are separate editorial decisions. Neither the downloadable inventory nor the public simulator establishes complete live-test eligibility.

## What can change between papers

The [video file inventory](../data/video-files.json) covers all 136 bilingual prompts, including sets that share footage. The browser chooses one representative per unique file for each draw, retaining that prompt's own ordered options and key. The Rust sampler draws without replacement, independently of past practice. Dates, language, seed, rule profile, question versions and answers are stored locally. Reopening after the deadline grades saved answers once. A media failure during a live attempt leaves it unscored.

Both local mocks show all three choices as soon as a video question opens, including when you return to an unanswered question. Clips start automatically with sound muted where the browser allows it. Learners can answer immediately, pause and resume playback, or reset to the first frame. Playback controls leave the deadline unchanged. Both mocks still require the offline video pack and media checks. This is a local study choice. The official simulator behavior observed above may differ from the controls at a test centre.

The answer grid, flags, recovery, receipt and practice history support independent study. A local attempt carries no government credit and cannot predict the specific questions on a live test.
