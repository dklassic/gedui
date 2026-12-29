//! Tests use the public query/event interface shared with the Wasm client.
use super::*;

const DAY: i64 = 86_400_000;
const TODAY: i64 = 20_000;
const MIDNIGHT: i64 = TODAY * DAY - 8 * 3_600_000; // 16:00 UTC the previous day.
const REV: &str = "0123456789abcdef01234567";

// Small controlled bank. All synthetic items use choice 2 as their key.
fn question(id: &str, section: &str) -> Question {
    let body = Text {
        q: "Pick an answer".into(),
        choices: ["One".into(), "Two".into(), "Three".into()],
        page: 1,
        image: None,
    };
    Question {
        id: id.into(),
        no: id[1..].parse().unwrap(),
        section: section.into(),
        rev: REV.into(),
        key: 2,
        zh: body.clone(),
        en: body,
        image: None,
    }
}

fn cars(count: usize) -> Engine {
    Engine::new(
        (1..=count)
            .map(|n| question(&format!("C{n:04}"), "safety"))
            .collect(),
    )
}

fn query(filter: &str) -> Query {
    Query {
        licence: "car".into(),
        filter: filter.into(),
        now: MIDNIGHT,
        ..Default::default()
    }
}

fn event(id: &str, offset: i64, action: Action) -> Event {
    Event {
        id: format!("{id}-{offset}"),
        item: id.into(),
        rev: REV.into(),
        at: MIDNIGHT + offset,
        action,
    }
}

fn grade(choice: u8, unsure: bool, assisted: bool) -> Action {
    Action::Grade {
        choice,
        unsure,
        assisted,
        language: "zh".into(),
    }
}

fn correct() -> Action {
    grade(2, false, false)
}
fn miss() -> Action {
    grade(1, false, false)
}

#[test]
fn taipei_midnight_is_the_review_boundary() {
    assert_eq!(day(MIDNIGHT - 1), TODAY - 1);
    assert_eq!(day(MIDNIGHT), TODAY);
    assert_eq!(day(MIDNIGHT + DAY - 1), TODAY);
    let mut e = cars(1);
    e.apply(event("C0001", -1, miss()));
    let mut due = query("due");
    due.now -= 1;
    assert!(e.select(&due).is_empty());
    due.now += 1;
    assert_eq!(e.select(&due), ["C0001"]);
}

#[test]
fn a_lucky_guess_is_correct_and_due_but_never_a_miss() {
    let mut e = cars(1);
    e.apply(event("C0001", 1, grade(2, true, false)));
    let r = &e.records["C0001"];
    assert!(r.answered && r.unsure);
    assert_eq!(
        (r.first, r.last, r.choice),
        (Some(true), Some(true), Some(2))
    );
    assert_eq!(r.due, Some(TODAY + 1));
    assert_eq!(e.select(&query("last")), ["C0001"]);
    assert_eq!(e.select(&query("unsure")), ["C0001"]);
    for filter in ["due", "wrong", "missed", "fresh", "remaining"] {
        assert!(e.select(&query(filter)).is_empty(), "{filter}");
    }
}

#[test]
fn confidence_resolves_on_due_success_and_spacing_uses_actual_review_day() {
    let mut e = cars(1);
    let id = "C0001";
    e.apply(event(id, 0, Action::Save { value: true }));
    e.apply(event(id, 1, Action::Unsure { value: true }));
    e.apply(event(id, 2, correct()));
    assert!(e.records[id].unsure); // Early retries cannot advance the interval.
    assert_eq!(e.records[id].due, Some(TODAY + 1));
    e.apply(event(id, DAY, correct()));
    assert!(!e.records[id].unsure);
    assert_eq!(e.records[id].due, Some(TODAY + 4));
    e.apply(event(id, 5 * DAY, correct())); // A day late.
    assert_eq!(e.records[id].due, Some(TODAY + 12));
    e.apply(event(id, 12 * DAY, correct()));
    assert_eq!(e.records[id].due, None);
    assert!(e.records[id].saved);
    e.apply(event(id, 13 * DAY, miss()));
    assert_eq!(e.records[id].due, Some(TODAY + 14));
    e.apply(event(id, 14 * DAY, correct()));
    assert_eq!(e.records[id].due, Some(TODAY + 17));
    assert_eq!(e.records[id].first, Some(true));
    assert_eq!(e.records[id].misses, 1);
}

#[test]
fn exposure_and_assisted_answers_do_not_grant_unaided_credit() {
    let mut e = cars(3);
    e.apply(event("C0001", 0, Action::Reveal));
    e.apply(event("C0002", 0, Action::Glance));
    assert_eq!(e.select(&query("revealed")), ["C0001", "C0002"]);
    assert_eq!(e.select(&query("fresh")), ["C0003"]);
    assert_eq!(e.records["C0001"].due, Some(TODAY + 1));
    assert_eq!(e.records["C0002"].due, None);
    // Seeing the key counts even if the UI later sends an unassisted grade.
    e.apply(event("C0001", 1, correct()));
    e.apply(event("C0002", 1, correct()));
    e.apply(event("C0003", 1, grade(3, false, true)));
    assert!(e.select(&query("remaining")).is_empty());
    assert!(e.select(&query("revealed")).is_empty());
    for r in e.records.values() {
        assert!(r.answered);
        assert_eq!((r.first, r.last, r.misses), (None, None, 0));
        assert_eq!(r.due, Some(TODAY + 1));
    }
    e.apply(event("C0001", DAY, miss()));
    e.apply(event("C0001", DAY + 1, grade(2, false, true)));
    let r = &e.records["C0001"];
    assert_eq!((r.first, r.last, r.misses), (None, Some(false), 1));
    assert_eq!(e.select(&query("wrong")), ["C0001"]);
}

#[test]
fn last_look_combines_reasons_once_and_keeps_resolved_misses_optional() {
    let mut e = cars(5);
    e.replay(vec![
        event("C0001", 0, grade(1, true, false)),
        event("C0001", 1, Action::Save { value: true }),
        event("C0002", 2, grade(2, true, false)),
        event("C0003", 3, miss()),
        event("C0003", 4, correct()),
        event("C0004", 5, Action::Save { value: true }),
        event("C0005", 6, correct()),
    ]);
    assert_eq!(e.select(&query("last")), ["C0001", "C0002", "C0004"]);
    assert_eq!(
        e.select(&query("last_all")),
        ["C0001", "C0002", "C0004", "C0003"]
    );
    assert_eq!(e.select(&query("missed")), ["C0001", "C0003"]);
    assert_eq!(e.select(&query("wrong")), ["C0001"]);
    assert_eq!(e.records["C0003"].first, Some(false));
    assert!(e.select(&query("due")).is_empty());
    for id in e.select(&query("last_all")) {
        let before = e.records[&id].clone();
        e.apply(event(&id, DAY, Action::Glance));
        let after = &e.records[&id];
        assert_eq!(
            (before.due, before.stage, before.unsure),
            (after.due, after.stage, after.unsure)
        );
        assert_eq!(
            (before.first, before.last, before.misses),
            (after.first, after.last, after.misses)
        );
    }
}

#[test]
fn last_look_orders_by_recency_within_a_group_but_due_starts_with_oldest() {
    let mut e = cars(3);
    e.replay(vec![
        event("C0003", -3 * DAY, grade(1, true, false)),
        event("C0003", -3 * DAY + 1, Action::Save { value: true }),
        event("C0002", -DAY, miss()),
        event("C0001", 0, miss()),
        event("C0003", 1, Action::Glance),
        event(
            "C0003",
            2,
            Action::Note {
                text: "Review near misses".into(),
            },
        ),
    ]);
    for seed in [0, 44] {
        let last = Query {
            seed,
            ..query("last")
        };
        assert_eq!(e.select(&last), ["C0001", "C0002", "C0003"]);
        let due = Query {
            seed,
            ..query("due")
        };
        assert_eq!(e.select(&due), ["C0003", "C0002"]);
    }
}

#[test]
fn finish_bank_survives_restart_and_never_pads_a_short_pool() {
    let mut history = (1..=6)
        .map(|n| event(&format!("C{n:04}"), n, correct()))
        .collect::<Vec<_>>();
    history.push(event("C0007", 7, Action::Reveal));
    let mut e = cars(10);
    e.replay(history.clone());
    let request = Query {
        seed: 42,
        ..query("fresh")
    };
    let fresh = e.select(&request);
    assert_eq!(fresh.len(), 3);
    assert_eq!(fresh.iter().collect::<HashSet<_>>().len(), 3);
    let remaining = Query {
        seed: 42,
        ..query("remaining")
    };
    let queue = e.select(&remaining);
    assert_eq!(queue.len(), 4);
    assert_eq!(queue.last().unwrap(), "C0007");
    history.extend(fresh.iter().map(|id| event(id, 8, correct())));
    let mut restored = cars(10);
    restored.replay(history);
    assert_eq!(restored.select(&remaining), ["C0007"]);
    assert!(restored.select(&request).is_empty());
    restored.apply(event("C0007", 9, correct()));
    assert!(restored.select(&remaining).is_empty());
    assert_eq!(restored.records.values().filter(|r| r.answered).count(), 10);
    assert_eq!(
        restored
            .records
            .values()
            .filter(|r| r.first == Some(true))
            .count(),
        9
    );
}

#[test]
fn finish_bank_recalculates_coverage_after_each_draw() {
    let mut e = Engine::new(vec![
        question("C0001", "attitude"),
        question("C0002", "attitude"),
        question("C0003", "safety"),
        question("C0004", "safety"),
        question("C0005", "safety"),
    ]);
    e.apply(event("C0001", 0, correct()));
    // Safety starts at 0/3 and remains behind 1/2 after its first draw.
    for seed in [1, 17, u32::MAX] {
        let request = Query {
            seed,
            ..query("remaining")
        };
        let ids = e.select(&request);
        assert_eq!(ids, e.select(&request));
        assert_eq!(ids.iter().collect::<HashSet<_>>().len(), 4);
        assert_eq!(ids[2], "C0002");
        assert!(!ids.iter().any(|id| id == "C0001"));
    }
}

#[test]
fn prioritizing_and_strict_filters_have_different_effects() {
    let mut e = cars(5);
    e.apply(event("C0001", 0, miss()));
    e.apply(event("C0002", 0, correct()));
    e.apply(event("C0003", 0, Action::Reveal));
    let ranked = |filter| {
        e.select(&Query {
            seed: 12,
            ..query(filter)
        })
    };
    assert_eq!(ranked("wrong"), ["C0001"]);
    assert_eq!(ranked("wrong_first")[0], "C0001");
    let new = ranked("new_first");
    assert_eq!(
        new[..2].iter().map(String::as_str).collect::<HashSet<_>>(),
        HashSet::from(["C0004", "C0005"])
    );
    assert_eq!(new[2], "C0003");
    for filter in ["new_first", "wrong_first", "mixed"] {
        let mut ids = ranked(filter);
        ids.sort();
        assert_eq!(ids, e.select(&query("all")));
    }
    assert!(ranked("unknown").is_empty());
}

#[test]
fn chronological_replay_is_idempotent_even_with_same_time_events() {
    let mut e = cars(2);
    let bookmark = event("C0001", 1, Action::Save { value: true });
    let mut unbookmark = event("C0001", 1, Action::Save { value: false });
    unbookmark.id.push('b'); // Same timestamp. The later ID wins.
    let mut history = vec![
        event("C0001", 0, miss()),
        bookmark,
        unbookmark,
        event(
            "C0001",
            2,
            Action::Note {
                text: "檢查單位".into(),
            },
        ),
        event("C0001", DAY, correct()),
    ];
    for action in history.iter().cloned() {
        assert!(e.apply(action));
    }
    assert!(!e.apply(history[0].clone()));
    let expected = serde_json::to_value(&e.records).unwrap();
    e.apply(event("C0002", 3, miss()));
    history.extend_from_within(..);
    history.reverse();
    for _ in 0..2 {
        e.replay(history.clone());
        assert_eq!(serde_json::to_value(&e.records).unwrap(), expected);
        let r = &e.records["C0001"];
        assert!(!r.saved);
        assert_eq!(r.misses, 1);
        assert_eq!(r.note, "檢查單位");
        assert_eq!(r.last, Some(true));
        assert_eq!(r.due, Some(TODAY + 4));
    }
}

#[test]
fn stale_or_malformed_events_cannot_consume_the_valid_event_id() {
    let mut e = cars(1);
    let valid = event("C0001", 0, correct());
    for invalid in [
        Event {
            rev: "previous".into(),
            ..valid.clone()
        },
        Event {
            item: "C9999".into(),
            ..valid.clone()
        },
        Event {
            at: -1,
            ..valid.clone()
        },
        Event {
            at: 8_640_000_000_000_001,
            ..valid.clone()
        },
        Event {
            action: grade(0, false, false),
            ..valid.clone()
        },
        Event {
            action: grade(4, false, false),
            ..valid.clone()
        },
    ] {
        assert!(!e.apply(invalid));
        assert!(e.records.is_empty());
    }
    assert!(e.apply(valid));
}

#[test]
fn edition_changes_reuse_only_unchanged_revisions() {
    let mut changed = question("C0002", "yield");
    changed.rev = "revised".into();
    changed.key = 1;
    let mut e = Engine::new(vec![
        question("C0001", "yield"),
        changed,
        question("C0004", "yield"),
    ]);
    e.replay(vec![
        event("C0001", 1, correct()),
        event("C0002", 2, correct()),
        event("C0003", 3, Action::Save { value: true }),
    ]);
    assert_eq!(e.select(&query("fresh")), ["C0002", "C0004"]);
    assert_eq!(e.records.len(), 1);
    assert!(e.apply(Event {
        rev: "revised".into(),
        ..event("C0002", 4, correct())
    }));
    assert_eq!(e.select(&query("wrong")), ["C0002"]);
}

#[test]
fn web_contract_round_trips_flattened_grade_and_default_query() {
    let raw = serde_json::json!({
        "type":"grade","at":MIDNIGHT,"item":"C0001","rev":REV,"id":"evt",
        "choice":2,"unsure":true,"assisted":false,"language":"en"
    });
    let grade: Event = serde_json::from_value(raw.clone()).unwrap();
    assert_eq!(serde_json::to_value(&grade).unwrap(), raw);
    let mut e = cars(1);
    e.apply(grade);
    let request: Query = serde_json::from_str(r#"{"licence":"car","filter":"unsure"}"#).unwrap();
    assert_eq!(e.select(&request), ["C0001"]);
}

#[test]
fn real_banks_keep_duplicate_printed_numbers_and_licences_separate() {
    let mut questions = vec![];
    for raw in [
        include_str!("../../../data/car.json"),
        include_str!("../../../data/moto.json"),
        include_str!("../../../data/scenario.json"),
    ] {
        let mut rows: Vec<Question> = serde_json::from_str(raw).unwrap();
        assert!(!rows.is_empty());
        for row in &mut rows {
            assert!(row.valid(), "{}", row.id);
            row.rev = REV.into();
        }
        questions.extend(rows);
    }
    let mut e = Engine::new(questions);
    let mut q = Query {
        search: "００１".into(),
        ..query("all")
    };
    assert_eq!(e.select(&q), ["C0001"]);
    q.licence = "moto".into();
    assert_eq!(e.select(&q), ["M0001", "S0001", "S0061"]);
    e.apply(event("C0001", 0, Action::Save { value: true }));
    e.apply(event("S0001", 0, Action::Save { value: true }));
    e.apply(event("S0061", 0, Action::Save { value: true }));
    e.apply(event("S0061", 1, grade(3, false, false)));
    q.topic = "images".into();
    q.filter = "remaining".into();
    assert_eq!(e.select(&q), ["S0001"]);
    q.filter = "saved".into();
    assert_eq!(e.select(&q), ["S0001", "S0061"]);
    assert_eq!(e.select(&query("saved")), ["C0001"]);
    q.filter = "all".into();
    q.topic = "penalties".into();
    for search in [
        "Ｍ００１７",
        "  新台幣 ３００ 元",
        "新臺幣300元",
        "ＰＡＳＳＥＮＧＥＲＳ or cargo",
    ] {
        q.search = search.into();
        assert!(e.select(&q).iter().any(|id| id == "M0017"), "{search}");
    }
    q.search = "ｍ００１７".into();
    q.topic = "images".into();
    assert!(e.select(&q).is_empty());
}

#[test]
fn localized_art_and_section_filters_work_without_a_shared_image() {
    let mut item = question("M0001", "yield");
    assert!(!item.illustrated());
    item.en.image = Some("moto/diagram.png".into());
    assert!(item.illustrated());
    item.zh.q = "閃光紅燈".into();
    let e = Engine::new(vec![item, question("M0002", "attitude")]);
    for topic in ["yield", "images", "signals"] {
        let q = Query {
            licence: "moto".into(),
            topic: topic.into(),
            ..query("all")
        };
        assert_eq!(e.select(&q), ["M0001"]);
    }
}

#[test]
fn reject_invalid_keys_or_incomplete_translations_before_indexing() {
    let q = question("M0001", "attitude");
    assert!(q.valid());
    for key in [0, 4] {
        assert!(!Question { key, ..q.clone() }.valid());
    }
    assert!(!Question { no: 0, ..q.clone() }.valid());
    let mut empty_prompt = q.clone();
    empty_prompt.zh.q = "  ".into();
    assert!(!empty_prompt.valid());
    let mut blank_choice = q.clone();
    blank_choice.en.choices[2].clear();
    assert!(!blank_choice.valid());
    let mut missing_page = q;
    missing_page.en.page = 0;
    assert!(!missing_page.valid());
}

#[test]
fn similar_wording_is_local_to_licence_and_does_not_consult_the_key() {
    let mut a = question("C0001", "safety");
    a.zh.q = "路邊黃色實線代表什麼？".into();
    let mut b = a.clone();
    b.id = "C0002".into();
    b.zh.q = "路邊紅色實線代表什麼？".into();
    b.key = 1;
    let mut bike = a.clone();
    bike.id = "M0001".into();
    let engine = Engine::new(vec![a, b, bike]);
    assert_eq!(engine.related("C0001"), ["C0002"]);
    assert!(engine.related("M0001").is_empty());
    assert!(engine.records.is_empty());
}
