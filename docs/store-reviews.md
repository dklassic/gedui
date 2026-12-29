# What Android and iOS learners want to keep or change

29 December 2026 · [Capability survey](survey.md) · [Community discussions](community-discussions.md) · [Implementation plan](implementation-plan.md#5-release-tests-from-store-reviews)

**Let people decide how to practise, and protect every answer once a test starts.** Learners value quick drills, visible progress, explanations under the question and a way to revisit mistakes. Across both stores, people also described losing their place, waiting for an update or being unable to finish a test. The first release should prove that a learner can finish, recover and review a session offline.

## Which app was reviewed

| Store record | How it was identified | What the evidence covers |
| --- | --- | --- |
| [Taiwan App Store](https://apps.apple.com/tw/app/id1018150472) · `1018150472` | [Apple metadata](https://itunes.apple.com/lookup?id=1018150472&country=tw) identifies Yu Chin Chia and `com.CuGi.DriverLicence`. | iPhone and iPad share this listing. Reviews cover several versions through 2.35.23 in December 2026. The store listed 2.35.25 when checked. |
| [Earlier Android listing](https://www.gameloop.com/tw/game/education/driverlicecne2.cugi.com.driverlicecne2) · `driverlicecne2.cugi.com.driverlicecne2` | Archived listing identifies Yu Chin Chia, version 2.12.20, the same subject and features, including professional and taxi banks. | Most Android evidence is from this package. The unusual spelling is the published package ID. |
| [Later Android listing](https://chrome-stats.com/d/com.cugi.driverlicensetw3) · `com.cugi.driverlicensetw3` | The archive identifies Yu Chin Chia, version 1.0.9 and the [same developer policy](https://policy.jiarb.org/privacy_policy.html). It records removal on 30 December 2025. | Only 16 distinct reviews across the two Play queries. They support specific observations about tablets, drills and history. Feature parity with the earlier package is unknown. |

Both direct Play detail pages returned HTTP 404 in Taiwan. The [developer’s live Play catalog](https://play.google.com/store/apps/developer?hl=zh_TW&gl=TW&id=Yu+Chin+Chia) contained other apps. Google Play still returned public review records by package ID. The Android samples predate both 2026 exam reforms. We cannot infer the reason for removal, current Android behavior or whether the two packages shared code or progress. Neither mobile binary was installed.

## Sample and interpretation

I screened **1,116 distinct review IDs** from the Taiwan storefronts, 500 from Apple and 616 from Play. I read individual reports and developer responses for the cases below. Dates are in Asia/Taipei. Reviewer locations, exam results and reported defects were not independently verified.

| Feed | Date range | Reviews | Ads | Comments or discussion | Wrong questions | Favorites | Updates | Crashes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Apple TW | 2023-08-01 to 2026-12-16 | 500 | 107 | 52 | 34 | 17 | 57 | 20 |
| ↳ Apple 2026 subset | 2026-01-01 to 2026-12-16 | 143 | 45 | 19 | 14 | 7 | 16 | 1 |
| Play earlier · zh_TW | 2023-12-01 to 2025-05-01 | 500 | 59 | 32 | 19 | 6 | 17 | 1 |
| Play later · zh_TW | 2025-11-24 to 2025-12-24 | 14 | 1 | 1 | 0 | 0 | 0 | 0 |

These are **mentions**, including praise, requests and complaints. Each row counts a review once per matching topic, using 廣告, 留言/討論/評論, 錯題, 收藏, 更新 and 閃退 respectively. Terms can overlap or miss synonyms. Apple includes titles and bodies. Play includes review bodies. Replies are excluded from counts. The Apple 2026 row is already included in the first row.

Play’s additional `en` queries yielded 100 earlier reviews (6 September 2021 to 20 April 2025) and two later reviews (7–30 December 2025). These mixed-language results inform the qualitative findings only. A language filter does not identify a reviewer’s language. The samples differ in dates and selection, so comparing complaint rates or ranking platforms would be misleading.

## Decisions supported by both stores

Review references below use Apple review IDs and the first eight characters of Play IDs. The [recheck instructions](#recheck-the-evidence) let a maintainer inspect a cited record while it remains in the feed.

| Decision | Android evidence | iOS evidence |
| --- | --- | --- |
| Offer adjustable drills beside a fixed mock | Later `336c25f7`, 22 Dec 2025, wanted to choose length. The developer explained that their mock preserved the exam mix. Earlier `11bc052e` praised new-first and wrong-first practice. | `12289148232` requested topic tests and totals. `14390950542` wanted sampling independent of previous answers. `14835923327` wanted exclusive new or wrong sets. |
| Preserve recall and uncertain answers | Earlier `552418ae` liked 默背 and starring repeat mistakes. `a5b6ff80` wanted to save uncertain items. `8dbce295` requested saving directly from similar questions. | `14386287992` liked swiping to reveal. `14889160745` wanted hidden answers to stay hidden. `14835923327` described losing a lucky guess from review. |
| Keep the explanation beside the question | Earlier `8dbce295` described an ad separating the prompt from its explanation in a screenshot. `5a85f334` valued comparing similar questions. Later `01c7c940` praised clear reasoning. | `14504668916` valued memory aids. `14143537700` described disruptive comments and trouble reporting them. `14776608418` reported comments unavailable on mobile data. |
| Protect the attempt from interruptions | Earlier `171f9c3b` and `0d0b2f80` reported the clock running behind ads. `4e4fe7e1` wanted Back confirmation. `c52f5910` in the supplemental feed reported a freeze on submission. | `14040274768` wanted confirmation before leaving. `14196426679` reported a crash at hand-in. `14417573672` reported a difference between the selected and scored choice. `14504476459` could not practise when ads failed to load. |
| Make progress and recovery understandable | Earlier `48f77900` and `aa4118cb` reported getting stuck during bank updates. `92d84946` requested a way to restart reading without waiting for a scroll animation. Later `511cdb27` flagged inaccurate history times. The developer recommended updating. | `11502537017` reported lost stars and test history after an update. `14139754253` reported a reset percentage in June 2026. `12777410917` wanted a clearer sense of remaining work. `11769485361` lost access after a tablet broke. |
| Support different screens and languages | Earlier `3081d44f` wanted landscape for readability. Later `7dd92da5` praised tablet landscape. Supplemental `9beb13a6` found the English difficult. | `14830998582` reported a tablet starting rotated by 90°. `14217523588` reported hard-to-understand Vietnamese and broken video text. `14860612880` expected Khmer from a screenshot and could not find it. |
| Explain what exam a mock represents | Earlier `cc6df6cd` questioned the order of videos and choices. `516028bd` reported a shortened mock with missing hazard questions. The developer recommended reconnecting and refreshing the bank. | `14161301385` praised practice matched to the test date. `14919323845` recommended also trying government practice. Compare current guidance before reproducing any historical behavior. |

### What changed in the roadmap

1. **Move recovery into the first preview.** Seventeen of Apple’s 20 reviews mentioning 閃退 were tied to version 2.33.11 on 7–9 September 2024. That cluster is a reason to test upgrade and recovery. Only one review in the 2026 subset used that term. A change in coverage after a bank revision also needs a different explanation from lost history.
2. **Give drills and mocks distinct controls.** Practice offers a length and filters. A timed mock has one exam profile and no reveals. The result view shows the exact last selected answer beside the official key. Preserve both sets of choices when comparing related questions.
3. **Keep peer learning useful offline.** Publish reviewed mnemonics and explanations first. Accept revision-specific corrections. Open discussion would need moderation, reporting and its own network failure state. Never make it a prerequisite for solving or reviewing a question.
4. **Retain an independent web path.** A learner changing devices or unable to find a store listing can open the PWA and import a previous backup. Offer an export reminder after meaningful progress. A local-only backup on a failed device cannot recover itself. Live sync remains a separate decision.

## Recheck the evidence

Apple’s [featured reviews](https://apps.apple.com/tw/app/id1018150472?see-all=reviews&platform=iphone) provide context. The counts use pages [1](https://itunes.apple.com/tw/rss/customerreviews/page=1/id=1018150472/sortby=mostrecent/json) through [10](https://itunes.apple.com/tw/rss/customerreviews/page=10/id=1018150472/sortby=mostrecent/json) of its most-recent Taiwan feed. The 2026 examples appear chiefly on [page 1](https://itunes.apple.com/tw/rss/customerreviews/page=1/id=1018150472/sortby=mostrecent/json) and [page 2](https://itunes.apple.com/tw/rss/customerreviews/page=2/id=1018150472/sortby=mostrecent/json). The historical crash cluster spans [page 6](https://itunes.apple.com/tw/rss/customerreviews/page=6/id=1018150472/sortby=mostrecent/json) and [page 7](https://itunes.apple.com/tw/rss/customerreviews/page=7/id=1018150472/sortby=mostrecent/json).

The [survey script](../scripts/survey_reviews.py) requests the newest public Google Play reviews with [google-play-scraper](https://github.com/JoMingyu/google-play-scraper) 1.4.0 for country `tw`. It requests 500 for the earlier `zh_TW` listing and up to 100 for each other Play query. Run from the project root with `uv`. The second command inspects two examples and any returned developer reply.

```sh
uv run --no-project scripts/survey_reviews.py
uv run --no-project scripts/survey_reviews.py 336c25f7 14835923327
```

The script prints aggregates by default. The repository contains no reviewer names, raw feed dump or copied review text. The public feeds rotate, so dates, totals and which IDs can be retrieved will change.
