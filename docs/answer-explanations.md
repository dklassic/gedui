# Bilingual answer explanations in GEDUI

30 December 2026 · [Capability survey](survey.md) · [Study and exam design](implementation-plan.md)

**Select 附詳解 / With explanations in Bank or Custom practice.** All 1,062 car and 902 motorcycle study questions have bilingual explanations. Each explains the official key, discusses each of the other two options and gives a memory aid. Switch languages to compare the reasoning. The [Chinese practice example](design-audit/car-explanation-zh.png) shows feedback for the selected mistake. The [English reading example](design-audit/motorcycle-explanation-en.png) shows both alternatives expanded.

These AI-generated study notes have not had a human or government review. The build checks each explanation against its question revision and answer key. The imported text and scoring keys stay separate from the notes. A note can explain why the official key needs qualification or why another choice is also defensible.

## How to use them

- In practice, check the answer. In reading, recall and Last look, reveal it. The selected mistake appears immediately, with remaining alternatives under a disclosure. Compare languages adds the second explanation and the second set of choices. Settings controls memory aids.
- Choose **題庫提醒 / Source notes** to find questions with a translation issue, a legal exception, a safety concern or an ambiguous key. Read the note alongside **Official key** after answering. Use **Official wording & corrections** to check the original pages.
- Open **Compare similar questions** for a follow-up. Expanding a question reveals the answer and records exposure for that licence. The crossing examples deliberately span both licences. **Common mix-ups** also has a breakdown for each question under **Choices and explanation**.
- In a timed mock, explanations stay out of the live paper and answer grid. After submission or timeout, scored receipts include explanations for matching questions, even blanks. Interrupted attempts show applicable source warnings without a full explanation. Local papers retain their displayed English wording and score. If the wording has since changed, a notice replaces the choice checkmarks. Changed question revisions never receive a new explanation.
- The installed bank contains the text and illustrations. Only external links require a connection. Study and scored receipt correction reports include the item, question revision, language, source pages, explanation version and check date. They exclude notes and answers. Nothing is automatically sent.

## Coverage and accuracy checks

The 1,949 new items extend the original 15 examples to the full study bank. The separate 136 video items remain outside this set.

| Bank | Questions | Source notes | English corrections |
| --- | ---: | ---: | ---: |
| Car | 1,062 | 46 | 10 |
| Motorcycle | 783 | 54 | 19 |
| Motorcycle scenarios | 119 | 5 | 4 |
| **Total** | **1,964** | **105** | **33** |

- Reproduced the three imports from the pinned Highway Bureau source files. Checked that all 1,964 explanation IDs, learning revisions and keys match the accepted edition. There are 3,928 explanations and 7,856 individual comments on the other choices across the two languages. Reviewed illustrations and compared both language versions, including negative questions that ask which action is wrong.
- Checked the legal references against Taiwan’s Ministry of Justice texts. The 1,578 article-linked questions cite 304 distinct articles. The other 386 link to the original question and separate supporting guidance. Across both groups, 422 questions include guidance.
- The [evidence review for the remaining 299 questions](additional-sources.md) records each source, the official choice and what the evidence supports. It includes 155 car questions, 127 motorcycle questions and 17 scenarios. The review led to 64 revisions to bilingual explanations or tips, 11 new source notes and two corrected English choices. These counts overlap. Some exam answers assume a particular vehicle, procedure or set of conditions.
- The 33 English corrections apply only to a matching revision and key. They appear in search, practice and new mock papers. The other 72 notes qualify the wording or answer without replacing the English text. All official scoring keys are unchanged.
- Exercised all items offline at 320 pixels in Chromium and WebKit. The checks covered both languages, all choices, answer positions, explanations, memory aids, warnings, reference targets and horizontal overflow. These tests verify what the app displays. The review of meaning and applicability was AI-assisted and can still miss errors.
- Related topics combine selected pairs with matches based on terminology, licence and shared rules. The app also offers similar wording from the bank. A suggested question can use a different answer position or have a different exception.

### Cases to check against the source

| Question | What the note explains | Evidence |
| --- | --- | --- |
| C0071, C0089, M0323 | The higher fine applies beyond the 40 km/h boundary. Exactly 40 over remains in the preceding penalty band. | [Traffic penalties, Art. 43](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040012&flno=43) and [fine schedule](https://law.moj.gov.tw/LawClass/LawGetFile.ashx?FileId=0000427700&lan=C) |
| C0221 | The direction of each white bar differs from the direction of the crossing as a whole. The official choice misstates the former. | [Markings, Art. 185](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=185) |
| M0578 | The English PDF switches who goes first with who yields. The displayed question follows the Chinese prompt about opposing turns into one lane. | [Road safety rules, Art. 102](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040013&flno=102) |
| M0531, M0534 | The officer’s wave directs traffic to proceed promptly. The English PDF instead describes a direction of travel. | [Highway Bureau hand signals, p. 33](https://ws.thb.gov.tw/Download.ashx?icon=..pdf&n=6aeV6aeb5Lq65omL5YaK5pu05paw5LqM54mILnBkZg%3D%3D&u=LzAwMS9VcGxvYWQvNDM2L3JlbGZpbGUvMTI4MjMvMjE3MTg2Lzg2Yzg4ODVmLTk1Y2UtNGFmOC04M2UyLWVmYWYzYzI2Y2VhOS5wZGY%3D#page=33) |
| S0040 | The original English reverses the throttle instruction during emergency braking. | [Freeway Bureau motorcycle manual, p. 35](https://www.freeway.gov.tw/UserFiles/file/%E5%A4%A7%E5%9E%8B%E9%87%8D%E6%A9%9F%E8%A1%8C%E9%A7%9B%E6%AA%A2%E6%A0%B8%E5%B0%88%E5%8D%80/inf/motorcycle%20safety_07.pdf#page=35) |
| M0042 | The official key omits a second unsafe option about loosening a tourniquet. | [American Red Cross tourniquet guidance](https://www.redcross.org/take-a-class/resources/articles/how-to-apply-a-tourniquet) |
| M0053, M0058 | The notes distinguish bystander CPR from a trained professional’s pulse assessment. | [American Heart Association adult basic life support](https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-basic-life-support) |

## Selected examples and sources

| Topic | Items | Official reference |
| --- | --- | --- |
| Railway crossing warnings | S0055, C0153, M0483 | [Road Traffic Safety Regulations, Art. 104](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040013&flno=104) |
| Flashing red and yellow | C0466, C0562, M0501, M0500 | [Signals, Art. 211](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=211) |
| Curb colours | C0125, C0126 | [No parking, Art. 168](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=168) and [no stopping, Art. 169](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=169) |
| Overtaking and meeting oncoming traffic | C0002, C0003 | [Overtaking, Art. 76](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=76) and [oncoming traffic, Art. 80](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=80) |
| Mirror and left-turn restriction | S0048, S0049 | [No left turn, Art. 74](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=74) and [MOTC guidance on mirrors](https://www.iot.gov.tw/zh_tw/proclamation/news/路口潛藏的危機－你看不到我-我看不到你-13052695) |
| Bend direction | M0699, M0700 | [Single bends, Art. 24](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=24) and [successive bends, Art. 25](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=25) |

M0483 choice 2 mentions checking one side in Chinese and both sides in English. Both versions then propose riding under the barrier. That shared error determines the answer in either language. The explanation makes the wording difference explicit. In S0049 the law link identifies the adjacent sign. The mirror’s function is illustrated in the [official scenario](../data/scenario/0049.jpg) and supported by the MOTC guidance above.

## One question in both apps

The [考駕照 App Store screenshot](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/6a/43/57/6a4357fa-1b19-890e-8930-0a65eeca19f4/4.png/2064x2752.png) shows motorcycle scenario 55. Its picture, prompt, three options and key match GEDUI’s [S0055 illustration](../data/scenario/0055.jpg) and the [Highway Bureau scenario sources](../data/scenario-sources.json), NTM-00366 and NTM-00067, page 55. Use the full ID. S0115 also has printed number 55 in the second set.

| After revealing the answer | GEDUI before the pilot | 考駕照, published screenshot |
| --- | --- | --- |
| What to do | Marks choice 1 and repeats the official answer text. | Shows the key with all three choices. |
| Why | Offers private notes, similar questions, both languages and the original source pages. S0055 originally had no authored explanation. | A featured, AI-labelled explanation connects the warning signals to the danger of entering the crossing and names a rule. Guest comments appear separately below. |
| Evidence | Checked S0055 and all six comparisons in Chinese and English in Chromium and WebKit with the origin disconnected. | One example. It cannot establish how many items have explanations, who checks them, whether they work offline or which languages are covered. |

The [store reviews](store-reviews.md) and [learner discussions](community-discussions.md) also describe useful memory aids and trouble accessing comments. An explanation bundled with GEDUI can stay available without a discussion service.

## Original survey examples

These two examples informed the pilot. The [packaged text](../data/explanations.json) includes the final wording, individual reasons for each wrong choice and memory aids.

### S0055 · Motorcycle · Choice 1

**為什麼選 1？** 看圖右側的紅色警示燈，再看正在放下的遮斷器。此時應減速，在遮斷器前停車，等遮斷器開放並確認安全後再通過。

**其他選項錯在哪裡？** 選項 2 把柵欄還沒完全放下當成可以加速通過的空檔。警示已經開始，這時就要停。選項 3 以為沒看到火車就能繞過柵欄，但停車的判斷依據是平交道的警示。

**Why 1?** Look at the red warning lights on the right and the gate coming down. Slow down and stop on the approach side of the gate. Wait for the gate to open and check that it is safe to cross.

**Why the other choices fail** · Choice 2 treats the gap under the moving gate as time to accelerate. The warning already requires a stop. Choice 3 relies on seeing a train. The warning applies even when the train is out of sight.

[Road Traffic Safety Regulations, Article 104, paragraph 1, subparagraph 1](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040013&flno=104) covers a guarded or gated crossing. A related car question, C0153, asks about an alarm **before** the gate moves. Its correct choice is **2**. This makes a good follow-up to check whether the learner recognized the warning instead of memorizing an answer number.

### C0466 · Car · Choice 2

**為什麼選 2？** 題目是閃光紅燈。先在停止線前停車，讓幹線道車輛先行，確認左右來車與行人都安全後再起步。選項 1 只提減速，漏了停車這一步。選項 3 把閃紅燈和閃黃燈的路權當成相同。

**Why 2?** The light is flashing red. Stop before the line, yield to main-road traffic and check both ways for vehicles and pedestrians before moving. Choice 1 misses the stop. Choice 3 incorrectly gives flashing red and flashing yellow the same priority.

[Traffic sign, marking and signal rules, Article 211](https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=211) distinguishes a stop and yield from a flashing yellow warning. Compare C0562, where the driver slows down and checks before proceeding.

## Maintaining the explanations

The first 15 explanations covered six comparison pairs and three railway questions. All study questions now have per-choice reasoning, and the six side-by-side comparisons remain available.

1. Inspect the original choices, key, illustration and both languages. Check the applicable clause and any exceptions. Have a second reviewer check the reasoning and translations, recording the actual review method. Revisit citations when regulations change, even if the question remains unchanged.
2. Edit [data/explanations.json](../data/explanations.json) by full question ID. Copy the exact learning revision and key from the built bank only after checking the item. Supply the authoring method, reviewer, check date, version, a bilingual rule reference or `officialQuestion`, and related IDs. Every `officialQuestion` needs a separate `guidance` source with a trusted HTTPS URL and both labels. Article references may also include guidance. Each language needs a reason for the correct answer and a reason keyed by each incorrect choice number. Include a memory aid in both languages. Add a bilingual `warning` for a conflict. A `correctedEnglish` entry requires the warning, the full prompt and all three choices in their original order. Increment the explanation version for editorial changes.
3. Run `npm run verify:cloudflare` with the video pack available for the timed mock tests and deployment dry run. The [packager](../crates/exam-data/src/main.rs) checks the content and excludes stale or removed items and links. Explanations are stored separately from the official records within the offline bank. Editing a reason preserves learner progress. A future video extension must also match the clip digest.
4. For learner trials, ask learners to explain the cue and try a related question with a different answer position the next day. Record how often learners can apply the rule. Learner trials are still pending.

To repeat the full offline walkthrough after building, run the optional [bank audit](../tests/preview.test.mjs) in both browser engines.

```sh
FULL_EXPLANATION_AUDIT=1 node --test --test-name-pattern 'all bilingual explanations render' tests/preview.test.mjs
FULL_EXPLANATION_AUDIT=1 BROWSER=webkit node --test --test-name-pattern 'all bilingual explanations render' tests/preview.test.mjs
```
