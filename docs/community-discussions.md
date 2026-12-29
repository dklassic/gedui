# How learners actually use 考駕照

29 December 2026 · [Project brief](../README.md) · [Store reviews](store-reviews.md) · [Revised implementation plan](implementation-plan.md) · [Acceptance tests](implementation-plan.md#6-release-tests-from-community-discussions)

**Let someone finish the bank in short sessions, find the questions that still confuse them and take those questions to the exam queue.** Learners combined [the app and a school booklet](https://www.dcard.tw/f/car/p/239926482), [app history and official practice](https://www.dcard.tw/f/car/p/256368269), or [a bank and homemade flashcards](https://www.ptt.cc/bbs/ShuangHe/M.1685687076.A.915.html). The most useful improvement is to keep track of the work between those steps.

One [car learner](https://www.dcard.tw/f/car/p/256552768) illustrates the whole problem. Around 60% completion, even the new-first setting seemed to bring back familiar, easy questions. A list ranked by other people's mistakes exposed harder material. The learner switched to 默背, saved uncertain questions and read those again before the exam. That sequence suggests three separate needs for **刷完剩餘 / Finish the bank**, **易混淆題 / Common mix-ups** and **考前速讀 / Last look**. The specific controls are design proposals.

## What the linked Dcard thread adds

The [original question](https://www.dcard.tw/f/talk/p/258717373) was about finding a recent download in Google Play. The public page returned the post and **24 visible top-level replies** dated May–December 2025, B1 and B3 through B25. The page displayed 61 comments, including conversations behind expansion controls. Only the visible top-level replies are counted here. A reply number is a locator, not an independent verified user.

| Evidence in the thread | What the learner valued or worried about | Design decision |
| --- | --- | --- |
| [B15](https://www.dcard.tw/f/talk/p/258717373/b/15) and [B20](https://www.dcard.tw/f/talk/p/258717373/b/20) | Both singled out the visible percentage. B15 found the answer buttons at the bottom too small. B20 had tried two apps and preferred the legibility and the bank based on aggregate errors. | Keep the percentage in view with its numerator and scope. Make the entire answer row selectable. Offer a short route to difficult items even before the learner has a mistake history. |
| [B8](https://www.dcard.tw/f/talk/p/258717373/b/8), [B13](https://www.dcard.tw/f/talk/p/258717373/b/13), [B14](https://www.dcard.tw/f/talk/p/258717373/b/14) and [B22](https://www.dcard.tw/f/talk/p/258717373/b/22) | Four replies specifically remembered funny comments. One recalled being nervous while waiting for a result. | Make room for warmth and short, memorable explanations. Test whether optional, reviewed memory aids help people distinguish two answers later. Humor alone says little about demand for posting accounts. |
| [B4](https://www.dcard.tw/f/talk/p/258717373/b/4), [B21](https://www.dcard.tw/f/talk/p/258717373/b/21), [B23](https://www.dcard.tw/f/talk/p/258717373/b/23) and [B25](https://www.dcard.tw/f/talk/p/258717373/b/25) | One could still find the iOS listing. Another worried about opening an installed copy before the exam. A returning motorcycle learner wanted it again for a car licence in September. A December reply reported availability again. | Provide a permanent web address, visible offline status and a portable backup. List only verified store links for our clients. Explain the limits of local recovery before deletion. |
| [B10](https://www.dcard.tw/f/talk/p/258717373/b/10), [B12](https://www.dcard.tw/f/talk/p/258717373/b/12) and [B16](https://www.dcard.tw/f/talk/p/258717373/b/16) | Some used one app for both licences. Another deleted it after passing. | Let learners archive one licence, export its history and start another with a clean progress bar. No mandatory account or daily streak. |
| [B7](https://www.dcard.tw/f/talk/p/258717373/b/7) and [B20](https://www.dcard.tw/f/talk/p/258717373/b/20) | One recalled paying NT$30. Another saw no pop-up ads on their setup. | Treat interruption as the problem to solve. These two comments cannot establish typical ad frequency or willingness to pay. |

The thread does not establish why a listing disappeared, which package each person used or what is available now. The [store identity check](store-reviews.md#which-app-was-reviewed) treats the two historical Android packages separately. We have no basis for attributing the removal to a particular dispute. We should write and review our own explanations, retain their sources and accept correction reports for specific revisions.

## What changes when we compare the accounts

| Learner need | Evidence and tension | Change to the first useful release |
| --- | --- | --- |
| See what is still missing | [One learner](https://www.dcard.tw/f/car/p/258034135) valued an apparently complete bank. [Another](https://www.dcard.tw/f/car/p/258505955) suspected omissions after two passes. [A third](https://www.mobile01.com/topicdetail.php?f=294&t=6968835) asked whether the named app was current. Different licences, dates and simulators make these impressions hard to compare. | Show the bank edition, check date, licence, language, included and excluded material. Account for remaining questions even when a clip is offline. Link directly to the official inventory. |
| Finish without seeing the same material again | [An app user](https://www.dcard.tw/f/car/p/256552768) encountered easy repeats. [A simulator user](https://www.reddit.com/r/taiwan/comments/1wxdm6d/recent_takers_of_motorcycle_driving_license_test/) refreshed for new questions. [A motorcycle learner](https://www.dcard.tw/f/vehicle/p/236885647) asked whether 100% guaranteed success. Replies described very different outcomes. | Add a persistent, finite path through unanswered questions across sets. Keep the option to mix in repeats for practice. At 100%, suggest an unaided mock or unresolved topics. Never translate coverage into pass odds. |
| Know where to start | A [beginner](https://www.dcard.tw/f/car/p/260060010) abandoned immediate quizzes to read 50–100 questions a day. An [English-language learner](https://www.reddit.com/r/taiwan/comments/1wxdm6d/recent_takers_of_motorcycle_driving_license_test/) wanted a handbook arranged by signs, violations and penalties. Others [started directly with drills](https://www.dcard.tw/f/car/p/260845716). | Put a small, searchable chapter index beside the ten-question starter. Let the learner read an example, practise its topic or skip straight to questions. Preserve their place in the chapter. |
| Learn why two choices differ | [A school handout](https://www.dcard.tw/f/car/p/239926482) helped with durations and fines. [Personal mnemonics](https://www.dcard.tw/f/exam/p/252734407) grouped dimensions. [A diagram discussion](https://www.reddit.com/r/taiwan/comments/1sm2ntu/learning_to_drive_in_taiwan/) shows how translation alone can leave a picture ambiguous. | Show one contrast at a time. Identify the condition, unit, gesture or symbol that changes the answer. Keep the original diagram zoomable. Label the tempting choice and explain its error after grading. |
| Get the benefit of peers without studying bad advice | [Keelung](https://www.ptt.cc/bbs/Keelung/M.1564726266.A.F64.html) and [another car account](https://www.dcard.tw/f/car/p/255604224) valued memory cues. [One account](https://www.dcard.tw/f/car/p/260845716) described how jokes relieved anxiety and also suggested an unreliable guessing shortcut. | Keep the official key, sourced reasoning, optional original mnemonic and private note separate. Let learners hide tips. Reject shortcuts that fail on a counterexample. Public discussion needs a separate moderation decision. |
| Use the last ten minutes well | [One writer](https://www.dcard.tw/f/car/p/239610589) saved misses for a final pass. [Another](https://www.ptt.cc/bbs/ShuangHe/M.1685687076.A.915.html) built Anki cards from every previous mistake. The [60% account](https://www.dcard.tw/f/car/p/256552768) also saved guesses. | Make Last look available immediately, even if nothing is due. Merge current misses, unresolved guesses and saves. Offer all historical misses as an option. Preserve spacing and scores. |
| Rehearse the interface | [One person](https://www.dcard.tw/f/vehicle/p/259195613) wondered if answers could be changed in the real test. [Another](https://www.dcard.tw/f/car/p/256368269) used the app for review and the official simulator for rehearsal. | Offer an optional three-item walkthrough with skip, flag, change, submit and receipt. Label it as our controls. Provide official practice beside it and make return to the saved review easy. |
| Understand the official wording | [An Android recommendation](https://tw.forumosa.com/t/motorcycle-licensing-question-learner-permit/243186) warned about awkward English. A [historical bilingual comparison](https://www.reddit.com/r/taiwan/comments/1i0gndt/comment/m6xu54u/) identified a possible missing unit. Its origin and current status are unclear. | Check units, exceptions, negations and choice mapping before accepting translations. Offer the official pair and a reviewed plain-language gloss after answering. Report suspect wording against the exact edition. |
| Get to the right official service | [A 2026 motorcycle account](https://www.dcard.tw/f/vehicle/p/261323008) combined app practice and government hazard education. [Another learner](https://www.reddit.com/r/taiwan/comments/1xw72a9/getting_the_scooter_license_in_taiwan_as_a/) struggled to navigate the site. | Move bilingual links for practice, hazard education and booking into the preview. Show where each goes, which require a network and what the study app cannot complete. |

### How this changes the store-based priorities

The [store review study](store-reviews.md#decisions-supported-by-both-stores) already supports custom lengths, strict filters, saved guesses, robust recovery and bilingual layouts. The discussions show what happens **between** sessions.

1. **First working slice.** A learner can start by reading or answering, leave halfway through and finish the remaining bank across sessions. They can find a guess again immediately. Test both licences on a small, explicitly partial pack.
2. **Before the first public practice preview.** Provide a few well-reviewed comparisons, a visible inventory, an offline final review and the official links. Test access with a failed update, a missing clip and a returning learner on a different device. Keep the primary button usable with one hand.
3. **Before each full mock.** Rehearse its controls, compare the current official flow, and state any differences. Preserve uniform exam sampling within the reviewed constraints. Personalized ordering belongs in study sessions.
4. **Later experiments.** A thread full of fond memories supports testing original tips. It does not settle moderation costs. A useful ranked list supports helping people discover gaps. It cannot validate a population error rate. Test those two benefits locally before considering public posts or collecting answer data.

## Source register and limits

The sample covers **25 distinct public threads** across Dcard (15), PTT (2), Mobile01 (2), Forumosa (1) and Reddit (5). The supplied thread above counts once. The other 24 are listed below by confidence in app identity. Each row covers one thread even if several replies or translations were consulted. These counts stay separate from the [1,116 store reviews](store-reviews.md).

We searched in Traditional Chinese and English for the full and abbreviated title, store IDs and package names, plus combinations of 新題優先, 錯題預測, 默背, 題庫, 筆試, 口訣, motorcycle, English, mock and question bank. We kept firsthand study accounts, questions and comparisons that identified an action or obstacle. We excluded promotional listings, repeated search hits, bare endorsements and unsupported claims about the developer from the findings. Each entry separates what someone did or asked from the proposed product response above.

### Four discussions with a full title or store link

| Discussion | Evidence and boundary |
| --- | --- |
| [Dcard · automatic car, 2022](https://www.dcard.tw/f/car/p/239610589) | Full title. Saved mistakes, used a school simulator for rehearsal and felt frequent ads interrupted study. Focusing heavily on penalties left this learner second-guessing easier questions. Keep mixed practice available. |
| [Dcard · professional small car, 2025](https://www.dcard.tw/f/car/p/258034135) | Full title. Valued completing the bank and retesting errors. The professional exam has its own rules. Only the study behavior transfers. |
| [Forumosa · motorcycle, 2024, posts 8–9](https://tw.forumosa.com/t/motorcycle-licensing-question-learner-permit/243186) | Post 9 links the earlier Android package and warns about English. Post 8 describes an off-screen action on the government hazard site. Treat that layout as a test case for our own player. |
| [Reddit · scooter, January 2026](https://www.reddit.com/r/taiwan/comments/1qg6phe/comment/o0a8lyc/) | The reply pairs the requested Apple ID with a different Android product, `net.eocbox.driverlicense`. It illustrates the difficulty of finding the matching client. It supplies no evidence about the target Android app. |

### Fourteen discussions with a short name, icon or matching features

| Discussion | Reported behavior |
| --- | --- |
| [Mobile01 · choosing study material](https://www.mobile01.com/topicdetail.php?f=294&t=6968835) | Asked about updates, the official simulator and a long manual. A reply suggested trying questions before targeted reading. |
| [Dcard · traffic-light icon and 60%](https://www.dcard.tw/f/car/p/256552768) | New-first felt repetitive. Used the error ranking to find unknown items, then recall and saved questions. |
| [Dcard · Kaohsiung car](https://www.dcard.tw/f/car/p/258505955) | Used new-first, wrong-first and the percentage across two passes, then compared official material and suspected gaps. |
| [Dcard · exam notes](https://www.dcard.tw/f/talk/p/256137826) | Valued stored questions and scores for each mock, selective explanations and error rankings. Ads were tolerable here. |
| [Dcard · car at 99%](https://www.dcard.tw/f/car/p/239926482) | Found both useful cues and chatter, used saves and mistakes, and consulted a school handout for similar numerical rules. |
| [Dcard · traffic-light app and exam anxiety](https://www.dcard.tw/f/car/p/260845716) | Liked the explanations and comic relief. Returned to printed signs for visual recall. |
| [Dcard · Huanan driving school](https://www.dcard.tw/f/car/p/256368269) | Began with signs and hand signals, used app history and tips, then rehearsed with the government simulator. |
| [Dcard · does 100% mean a pass?](https://www.dcard.tw/f/vehicle/p/236885647) | Replies included a claimed pass around 60% and a retake around 96%. The anecdotes cannot calibrate readiness. |
| [Dcard · changing answers](https://www.dcard.tw/f/vehicle/p/259195613) | Could go back in practice and asked whether the same was possible in the real test. |
| [PTT · Keelung](https://www.ptt.cc/bbs/Keelung/M.1564726266.A.F64.html) | Appreciated automatic mistake records, peer reasoning and mnemonics. |
| [PTT · ShuangHe](https://www.ptt.cc/bbs/ShuangHe/M.1685687076.A.915.html) | Used two apps and the official bank. Made last-day Anki cards. The reported stale bank belonged to the other app. |
| [Dcard · 2026 motorcycle process](https://www.dcard.tw/f/vehicle/p/261323008) | Described reaching 91% in the app and using the separate government hazard service. |
| [Reddit · motorcycle learning materials](https://www.reddit.com/r/taiwan/comments/1wxdm6d/recent_takers_of_motorcycle_driving_license_test/) | The original poster wanted topic chapters and refreshed for new draws. A reply described the traffic-light app, bilingual practice and peculiar wording. |
| [Dcard · car study tips](https://www.dcard.tw/f/car/p/255604224) | Valued explanations, memory tips and humor. Reported seeing more new questions on a website. |

### Six discussions about the wider learning process

| Discussion | Why it matters |
| --- | --- |
| [Mobile01 · repeated mock exams](https://www.mobile01.com/topicdetail.php?f=266&t=5111634) | Even after about 50 runs a learner worried about questions they had rarely seen. |
| [Dcard · reading before drills](https://www.dcard.tw/f/car/p/260060010) | A beginner felt lost jumping straight into questions. Reading first made practice approachable. |
| [Dcard · motorcycle scenario notes](https://www.dcard.tw/f/exam/p/252734407) | A learner organized examples and memory cues around conditions they confused. |
| [Reddit · comparing language versions](https://www.reddit.com/r/taiwan/comments/1i0gndt/comment/m6xu54u/) | A side-by-side reading of a historical question suggested a missing unit in English. |
| [Reddit · dashboard symbols](https://www.reddit.com/r/taiwan/comments/1sm2ntu/learning_to_drive_in_taiwan/) | A learner could translate the text but could not tell which labels were intentionally incorrect. |
| [Reddit · Kaohsiung scooter process](https://www.reddit.com/r/taiwan/comments/1xw72a9/getting_the_scooter_license_in_taiwan_as_a/) | A learner with limited Mandarin had trouble finding the right hazard education and registration pages. |

These are self-selected accounts. Exam success stories, indexed discussions and readers comfortable posting publicly are overrepresented. The short title can describe several products. Versions and devices are often unknown, some material predates the [2026 reforms](survey.md#exam-rules-to-model), and public pages can omit nested replies. We cannot estimate feature demand, compare pass rates, verify alleged omissions or infer current app behavior from this sample. Use the [official sources](survey.md#what-the-source-files-actually-contain) for the bank and rules, and use the discussions to decide what to test with learners.
