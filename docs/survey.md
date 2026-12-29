# What 考駕照 does and what to improve

Taiwan storefronts and public sources checked 29 December 2026 · [Project brief](../README.md) · [Android and iOS reviews](store-reviews.md) · [Community discussions](community-discussions.md) · [Implementation plan](implementation-plan.md)

**Keep the path from an answer to an explanation and another attempt.** The strongest opportunity is to remember the difference between getting an answer right, guessing it and recognizing the rule later. A learner should be able to review all three cases and know which scores came from a timed, unassisted test.

The [answer explanation survey](answer-explanations.md) compares the same railway-crossing question in both apps and documents GEDUI’s 1,964 bilingual explanations, including reasons for each wrong choice.

## What the evidence supports

The [Taiwan listing](https://apps.apple.com/tw/app/id1018150472) showed 4.8 out of 5 from roughly 19,000 ratings. [Apple’s metadata](https://itunes.apple.com/lookup?id=1018150472&country=tw) dated version 2.35.25 to 23 December in Taiwan. The listing markets a 2027 edition based on December 2026 content. The marketing year tells us little about the effective date of a particular rule.

The [earlier Android listing](https://www.gameloop.com/tw/game/education/driverlicecne2.cugi.com.driverlicecne2) advertised similar licences, analysis, night mode and road-test animations. The [later Android record](https://chrome-stats.com/d/com.cugi.driverlicensetw3) uses a different package and version sequence. Neither appeared in [Yu Chin Chia’s live Play catalog](https://play.google.com/store/apps/developer?hl=zh_TW&gl=TW&id=Yu+Chin+Chia). The [cross-platform study](store-reviews.md) distinguishes what learners reported for each version.

The capability table below focuses on Apple’s listing and screenshots. No installed build was tested. Screenshots can predate the current version. The public materials do not establish offline behavior, translation completeness, current coverage, prediction accuracy or how the service computes its statistics.

| Capability | Public evidence | Proposed response |
| --- | --- | --- |
| Exam selection | The [listing](https://apps.apple.com/tw/app/id1018150472) advertises 1,800+ motorcycle, 1,400+ car, 300+ small and 400+ large professional mechanics questions, plus 6,900+ regional taxi-registration questions. | Put the selected licence in the header. Show eligible items, excluded items and source revision for that licence and language. Give mechanics and taxi tests independent rules. |
| Search and browsing | The [bank screenshot](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/65/12/03/65120340-1b22-e49a-0f3f-ccbb660ec8af/3.png/2064x2752.png) shows numbered signs, search, stars, answers and comment counts. [Reviewers](https://apps.apple.com/tw/app/id1018150472?see-all=reviews&platform=iphone) describe answer hiding and prioritizing unseen items. | Remember visibility in browse mode. Search by number, sign or bilingual term. Filter by topic, item format, saved state or prior performance. Keep answer text out of unattempted search results. |
| Simulations | The [mock screenshot](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/bb/72/c7/bb72c724-392e-d553-630f-bd142c59cbd7/5.png/2064x2752.png) shows a clock, reveal control, numbered choices, navigation and submission. | Preserve assisted drills. Offer a separate timed mock with nonrevealing flags, automatic submission and post-test review. Never count a peek as unassisted success. |
| Explanation and discussion | The [discussion screenshot](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/6a/43/57/6a4357fa-1b19-890e-8930-0a65eeca19f4/4.png/2064x2752.png) shows one law-citing explanation labeled AI above guest comments. The [developer policy](https://policy.jiarb.org/privacy_policy.html) documents question-linked comments, selection as explanations and reports. | Put the official key first, then separately reviewed reasoning, why a tempting alternative fails and a clearly labeled memory aid. Let users report a specific revision. Start with private notes. |
| Analysis and retention | The [analytics screenshot](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/23/0d/15/230d1538-c494-5bd0-0e30-a6731f094d47/2.png/2064x2752.png) shows error ranks, percentages and choice distributions. [Reviews](https://apps.apple.com/tw/app/id1018150472?see-all=reviews&platform=iphone) mention completion, similar items, history, favorites and predicted mistakes. | Give each recommendation a reason. Show counts, dates, scope and sample sizes. Keep completion and accuracy separate. Avoid a predicted pass probability without evidence. |
| Road test and resources | The [menu screenshot](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/5a/e1/c7/5ae1c782-d828-c672-fd08-70e6545b087c/1.png/2064x2752.png) advertises car and motorcycle panoramas, motorcycle animation, official resources and feedback. | Link to authorities immediately. Later offer original, step-by-step diagrams, accessible alternatives, scoring references and venue-specific sequences where verified. |
| Reach and access | [Apple](https://apps.apple.com/tw/app/id1018150472) lists iPhone and iPad, night mode and six app languages including Traditional Chinese, English, Japanese, Indonesian, Thai and Vietnamese. The menu shows font controls. The listing lacks an accessibility declaration. | Start with Traditional Chinese and English. Choose interface and question languages independently. Test large text, keyboard, screen readers and dark mode. Preserve the meaning and colors of signs. |
| Cost and privacy | [Apple](https://apps.apple.com/tw/app/id1018150472) lists free access, ads and NT$30 ad removal. The [policy](https://policy.jiarb.org/privacy_policy.html) describes account-free use, IP and device records, AdMob, Firebase analytics and crash reports. | Keep study local, with no ad SDK or required account. Provide export, import and deletion. Explain any future server-bound features separately. |

## Requests worth designing for

These examples from [Apple’s featured reviews](https://apps.apple.com/tw/app/id1018150472?see-all=reviews&platform=iphone) and [recent Taiwan reviews](https://itunes.apple.com/tw/rss/customerreviews/page=1/id=1018150472/sortby=mostrecent/json) are part of a [larger study of 1,116 store reviews](store-reviews.md). Feed timestamps below use Taiwan dates. The examples illustrate needs without establishing defect prevalence or whether later builds resolved a complaint.

| Evidence | Decision and acceptance case |
| --- | --- |
| 25 September praised priority ordering. 26 November requested exclusive sets and a way to save a lucky guess. | Distinguish “new first” from “only new.” With three eligible items, a ten-item request offers three. Save a correct guess without polluting the mistakes list. |
| 31 October requested fines and hand gestures. 9 December requested a persistent answer setting. | Provide subject filters including 罰鍰 and 指揮手勢. After relaunch, hidden answers stay hidden. A visible browse key can never leak into a mock. |
| 16 July 2024 requested separate favorites. 10 August 2025 requested progress across devices. | Keep even identical questions separate by licence. A second device can import an explicit backup without signing in or duplicating attempts. |
| Three reports on 8–9 October 2026 described ads blocking use. Other reviewers valued the community’s mnemonics. | A broken network dependency cannot obstruct the next question. Publish reviewed tips in the offline edition and keep any later discussion optional. |
| A May review asked for actual road-test order. A December review recommended comparing with government practice. | Label venue, review date and uncertainty. Provide a direct official handoff and state which formats the local mock can cover. |

## Exam rules to model

The [official simulator’s Chinese notice](https://www.mvdis.gov.tw/m3-simulator-drv/) gives 50 questions at two points each and an 85-point threshold for both ordinary exams. It explicitly describes its practice pool as a subset. Use the published banks for import. A score of 42 correct is 84 and fails. With 43 correct, 86 is the first passing score. Display the official threshold of 85.

| Licence | Effective date and verified constraints | What remains to check |
| --- | --- | --- |
| Ordinary motorcycle | From 30 January 2026, allow 30 minutes for 50 three-option questions. The published shares imply 12 on attitudes, 12 on yielding, 11 on safe driving and 15 on hazard perception. The last 15 comprise 10 hazard video and 5 scenario items. [Reform notice](https://www.thb.gov.tw/News_Content_table.aspx?n=12181&s=288181) · [Highway Bureau FAQ, pp. 4–6](https://ws.thb.gov.tw/Download.ashx?icon=.pdf&n=6ZmE5Lu2LeW4uOimi1FBLnBkZg%3D%3D&u=LzAwMS9VcGxvYWQvNDQwL3JlbGZpbGUvMTIzMzEvNDI5NS8zNzM3YTVkMS1hYTZlLTRkMjUtYWRkZC0yYjU2MGMyNDY4YjcucGRm#page=4) | Reconcile current files, verify the section mapping, check video playback behavior and confirm the derived allocation against current guidance before release. |
| Ordinary car | From 30 June 2026, allow 30 minutes for 50 three-option questions, including five hazard videos and required speed-management coverage. [Reform notice](https://www.thb.gov.tw/News_Content_table.aspx?n=12181&s=300189) · [Highway Bureau explainer, p. 19](https://ws.thb.gov.tw/001/Upload/436/ebook/ebook_158532/pdf/full.pdf#page=19) · [Taipei Motor Vehicles Office](https://tpcmv.thb.gov.tw/cp.aspx?n=9438) | The sources checked do not establish exact weights for the remaining 45. The number of rows per section is insufficient evidence. Identify any locally chosen weighting as an approximation. |

Select rules by the intended test date in Taiwan. Exclude older true/false sets from both ordinary mocks. Preserve the distinction between practice and the [official motorcycle hazard education service](https://hpt.thb.gov.tw/). The app cannot certify completion of government steps.

## What the source files actually contain

I compared the numbered answer columns in the downloaded Traditional Chinese and English main PDFs using PDFKit text extraction. I normalized page boundaries to newlines, matched a leading item number and answer 1–3 with optional parentheses, and required a continuous sequence without duplicates before comparing the two ordered lists. **All 1,898 main-bank answer positions matched across the two languages.** This check says nothing about translation quality, image matching, separate scenario or video sets, or eligibility on the day of the exam.

| Official catalog and files | Observed on 29 December | Import consequence |
| --- | --- | --- |
| [Cars](https://www.thb.gov.tw/News_Download.aspx?n=284&sms=12823) · TC-00579 / TC-00578 | Chinese 79 pages, English 86. Both contain 1–1,090. Catalog dates differ, 15 and 3 December respectively. Early items depend on sign artwork. | A page number cannot be a translation key. Preserve artwork and compare option order. |
| [Car hazard questions](https://www.thb.gov.tw/News_Download.aspx?n=284&sms=12823) · TC-00565 / TC-00564 | The Chinese table adds ten prompts linked to clip IDs 202601–202610. Question 09 depends on the relative order of its choices. | The combined 1,100 candidates match the reform announcement. Keep choices in published order and inspect clip links separately from the text. |
| [Motorcycles](https://www.thb.gov.tw/News_Download.aspx?PageSize=50&n=82&page=1&sms=12823) · NTM-00725 / NTM-00724 | Chinese 62 pages, English 85. Both contain 1–808. Both catalog entries show 8 December. The Chinese download filename still suggests 804. | Derive counts from parsed rows and check content changes even when the name stays the same. |
| [Motorcycle scenarios and video questions](https://www.thb.gov.tw/News_Download.aspx?PageSize=50&n=82&page=1&sms=12823) · NTM-00366 / NTM-00714 | The combined Chinese scenario file has 120 pages. Pages 1 and 61 each start a new sequence at 1 and put the key in different places. The separate Chinese video table reaches 126. Older and split scenario files are also listed. | Treat sections as separate sources of identity. Do not add overlapping downloads. The total of 808 + 120 + 126 gives **1,054 candidates** against 1,050 at launch. Check additions, withdrawals and duplicates before claiming coverage. |

The advertised totals, the launch counts and the currently downloadable files describe different things. The evidence cannot establish that the commercial app scores retired items. Our app should display a dated denominator drawn from its own reviewed edition.

<details>
<summary>Identify the five PDFs in the structural check</summary>

These SHA-256 digests identify the exact downloads used for the main answer-column and scenario layout checks. A different digest calls for a new comparison, even if the catalog ID is unchanged.

| Catalog ID | SHA-256 |
| --- | --- |
| TC-00579 | `e85e2008823216d306bcc9439d41aac978a2d527868613458094a6c8c682b0de` |
| TC-00578 | `ba418e2cbf1e1959527c52bdf15fd1fed8fcf26985415c453895821eb87a43ed` |
| NTM-00725 | `916565e34bfa7040034877cf9dc992bad3d0007a2734985fb9e9854fff4fb529` |
| NTM-00724 | `f40dc7843fe0a6c9aecd84719dccdaad6521f16e3c62eee2bbf8152d1bcf8430` |
| NTM-00366 | `bed39ec9b0755b24ffeb242100873edc82d99f1330af4d631edddfa889ff8907` |

</details>

Both [car](https://www.thb.gov.tw/News_Download.aspx?n=284&sms=12823) and [motorcycle](https://www.thb.gov.tw/News_Download.aspx?n=319&sms=12823) main catalogs list eight languages. Khmer and Burmese extend the six listed on the App Store. Publish a coverage matrix per language, section and asset type. Check each translation before linking it to a shared answer history.

## Reuse and follow-on modules

- The [Highway Bureau’s open-use notice](https://www.thb.gov.tw/cp.aspx?n=439) calls for attribution, excludes agency branding and flags possible special restrictions on media and other works. Record the publisher, terms, scope and exceptions for each asset, including linked files on other hosts. Link out where redistribution remains unresolved. Use original explanations, designs and examples. Exclude commercial artwork, comments and answer statistics from ingestion.
- [Professional mechanics](https://www.thb.gov.tw/News_Download.aspx?n=479&sms=12823) includes separate small and large vehicle materials and true/false questions. Verify scoring for each before enabling timed sessions. [Taxi registration](https://ou3.npa.gov.tw/law/Law/FlaDetail/F1000364?no=000005) tests operating rules and local geography, each with a separate 70-point pass requirement. Start with one jurisdiction using [Tainan traffic police guidance](https://www.tnpd.gov.tw/traffic/News/Details/49966?sClass=1&unid=cac900f8-8588-ac3f-a408-7c928310cb0c) and the [National Police Agency taxi portal](https://tx2.npa.gov.tw/tms_front/index.html).
- For road-test instruction, use the local authority’s [car](https://tpcmv.thb.gov.tw/cp.aspx?n=9438) and [motorcycle](https://tpcmv.thb.gov.tw/cp.aspx?n=9435) assessment references. Keep venue-specific observations distinct from national requirements. Never imply that an example route is guaranteed.
