//! Pure study engine. Dates are Taiwan calendar days, never browser-local dates.
pub mod mock;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet, VecDeque};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Text {
    pub q: String,
    pub choices: [String; 3],
    pub page: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Question {
    pub id: String,
    pub no: u32,
    pub key: u8,
    pub zh: Text,
    pub en: Text,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub image: Option<String>,
    #[serde(default)]
    pub rev: String,
    #[serde(default)]
    pub section: String,
}

impl Question {
    pub fn licence(&self) -> &'static str {
        if self.id.starts_with('C') || self.id.starts_with("VC") {
            "car"
        } else {
            "moto"
        }
    }
    pub fn illustrated(&self) -> bool {
        self.image.is_some() || self.zh.image.is_some() || self.en.image.is_some()
    }
    pub fn valid(&self) -> bool {
        (1..=3).contains(&self.key)
            && self.no > 0
            && [&self.zh, &self.en].iter().all(|text| {
                text.page > 0
                    && !text.q.trim().is_empty()
                    && text.choices.iter().all(|x| !x.trim().is_empty())
            })
    }
}

pub fn day(ms: i64) -> i64 {
    (ms + 28_800_000).div_euclid(86_400_000)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Event {
    pub id: String,
    pub at: i64,
    pub item: String,
    pub rev: String,
    #[serde(flatten)]
    pub action: Action,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Action {
    Grade {
        choice: u8,
        unsure: bool,
        assisted: bool,
        language: String,
    },
    Reveal,
    Glance,
    Save {
        value: bool,
    },
    Unsure {
        value: bool,
    },
    Note {
        text: String,
    },
}

#[derive(Debug, Default, Clone, Serialize)]
pub struct Record {
    pub answered: bool,
    pub exposed: bool,
    pub first: Option<bool>,
    pub last: Option<bool>,
    pub choice: Option<u8>,
    pub misses: u32,
    pub saved: bool,
    pub unsure: bool,
    pub due: Option<i64>,
    pub stage: usize,
    pub note: String,
    pub at: i64,
}
impl Record {
    fn again(&mut self, today: i64) {
        self.stage = 0;
        self.due = Some(today + 1);
    }
    fn apply(&mut self, event: &Event, key: u8) {
        use Action::*;
        let today = day(event.at);
        if !matches!(event.action, Glance | Note { .. }) {
            self.at = event.at;
        }
        match &event.action {
            Save { value } => self.saved = *value,
            Note { text } => self.note = text.clone(),
            Unsure { value } => {
                self.unsure = *value;
                if *value {
                    self.again(today)
                }
            }
            Reveal | Glance => {
                self.exposed = true;
                if matches!(event.action, Reveal) {
                    self.again(today)
                }
            }
            Grade {
                choice,
                unsure,
                assisted,
                ..
            } => {
                let correct = *choice == key;
                let helped = *assisted || (!self.answered && self.exposed);
                if !self.answered && !helped {
                    self.first = Some(correct)
                }
                self.answered = true;
                self.choice = Some(*choice);
                if !helped {
                    self.last = Some(correct);
                    self.misses += u32::from(!correct);
                }
                self.unsure |= *unsure;
                if *unsure || !correct || helped {
                    self.again(today);
                } else if self.due.is_some_and(|d| d <= today) {
                    self.unsure = false;
                    self.due = [3, 7].get(self.stage).map(|delta| today + delta);
                    self.stage += 1;
                }
            }
        }
    }
    fn matches(&self, filter: &str, today: i64) -> bool {
        match filter {
            "all" | "mixed" | "new_first" | "wrong_first" => true,
            "remaining" => !self.answered,
            "fresh" => !self.answered && !self.exposed,
            "revealed" => self.exposed && !self.answered,
            "wrong" => self.last == Some(false),
            "missed" => self.misses > 0,
            "saved" => self.saved,
            "unsure" => self.unsure,
            "due" => self.due.is_some_and(|d| d <= today),
            "last" | "last_all" => {
                self.saved
                    || self.unsure
                    || self.last == Some(false)
                    || (filter == "last_all" && self.misses > 0)
            }
            _ => false,
        }
    }
}
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct Query {
    pub licence: String,
    pub filter: String,
    pub topic: String,
    pub search: String,
    pub seed: u32,
    pub now: i64,
}
fn normalize(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .filter(|c| !c.is_whitespace())
        .map(|c| match c {
            '臺' => '台',
            '！'..='～' => char::from_u32(c as u32 - 0xfee0).unwrap(),
            _ => c,
        })
        .collect()
}

struct Indexed {
    q: Question,
    searchable: String,
    phrases: Vec<[char; 3]>,
    tags: Vec<&'static str>,
}
impl Indexed {
    fn new(q: Question) -> Self {
        let searchable = normalize(&format!(
            "{} {} {} {} {}",
            q.id,
            q.zh.q,
            q.en.q,
            q.zh.choices.join(" "),
            q.en.choices.join(" ")
        ));
        let mut tags = Vec::new();
        if q.illustrated() {
            tags.push("images")
        }
        for (topic, patterns) in [
            (
                "signals",
                &[
                    "號誌",
                    "紅燈",
                    "黃燈",
                    "綠燈",
                    "指揮",
                    "手勢",
                    "閃光",
                    "交通警察",
                ][..],
            ),
            (
                "penalties",
                &["罰鍰", "罰款", "吊銷", "吊扣", "記點", "拘役"],
            ),
            ("speed", &["速限", "限速", "超速", "車速", "時速", "速度"]),
            ("parking", &["停車", "停放", "停靠", "停等"]),
        ] {
            if patterns.iter().any(|w| searchable.contains(w)) {
                tags.push(topic)
            }
        }
        // Index all three choices equally. Ranking must never consult the key.
        let mut phrases = Vec::new();
        for field in std::iter::once(&q.zh.q).chain(&q.zh.choices) {
            if matches!(
                field.as_str(),
                "圖中所示的意義為何？" | "請選出符合圖示的選項。"
            ) {
                continue;
            }
            let text: Vec<char> = normalize(field)
                .chars()
                .filter(|c| c.is_alphanumeric())
                .collect();
            for part in text.windows(3) {
                phrases.push([part[0], part[1], part[2]]);
            }
        }
        phrases.sort_unstable();
        phrases.dedup();
        Self {
            q,
            searchable,
            phrases,
            tags,
        }
    }
}

pub struct Engine {
    items: Vec<Indexed>,
    indices: HashMap<String, usize>,
    pub records: BTreeMap<String, Record>,
    seen: HashSet<String>,
}
impl Engine {
    pub fn new(questions: Vec<Question>) -> Self {
        Self {
            indices: questions
                .iter()
                .enumerate()
                .map(|(i, q)| (q.id.clone(), i))
                .collect(),
            items: questions.into_iter().map(Indexed::new).collect(),
            records: BTreeMap::new(),
            seen: HashSet::new(),
        }
    }
    pub fn replay(&mut self, mut events: Vec<Event>) {
        events.sort_by(|a, b| (a.at, &a.id).cmp(&(b.at, &b.id)));
        self.seen.clear();
        self.records.clear();
        for e in events {
            self.apply(e);
        }
    }
    pub fn apply(&mut self, event: Event) -> bool {
        let Some(index) = self.indices.get(&event.item) else {
            return false;
        };
        let q = &self.items[*index].q;
        if q.rev != event.rev
            || !(0..=8_640_000_000_000_000).contains(&event.at)
            || matches!(event.action,Action::Grade {choice,..} if !(1..=3).contains(&choice))
            || !self.seen.insert(event.id.clone())
        {
            return false;
        }
        self.records
            .entry(q.id.clone())
            .or_default()
            .apply(&event, q.key);
        true
    }
    /// Find similar wording, never a predicted difficulty. Use common Chinese
    /// phrases so a translation switch preserves the same adjacent questions.
    pub fn related(&self, id: &str) -> Vec<&str> {
        let Some(&i) = self.indices.get(id) else {
            return vec![];
        };
        let origin = &self.items[i];
        let mut matches = Vec::new();
        for candidate in &self.items {
            if candidate.q.licence() != origin.q.licence() || candidate.q.id == id {
                continue;
            }
            let shared = candidate
                .phrases
                .iter()
                .filter(|p| origin.phrases.binary_search(p).is_ok())
                .count();
            let total = origin.phrases.len() + candidate.phrases.len();
            if shared >= 3 && shared * 10 >= total {
                matches.push((
                    std::cmp::Reverse(shared * 2000 / total),
                    candidate.q.id.as_str(),
                ));
            }
        }
        matches.sort_unstable();
        matches.into_iter().take(2).map(|(_, id)| id).collect()
    }

    pub fn select(&self, query: &Query) -> Vec<String> {
        let search = normalize(&query.search);
        let num = search.parse::<u32>().ok();
        let today = day(query.now);
        let blank = Record::default();
        let mut coverage: BTreeMap<&str, (usize, usize)> = BTreeMap::new();
        let mut pool = Vec::new();
        let filter = query.filter.as_str();
        for item in &self.items {
            let q = &item.q;
            if q.licence() != query.licence {
                continue;
            }
            if !matches!(query.topic.as_str(), "" | "all")
                && query.topic != q.section
                && !item.tags.contains(&query.topic.as_str())
            {
                continue;
            }
            if let Some(n) = num {
                if q.no != n {
                    continue;
                }
            } else if !item.searchable.contains(&search) {
                continue;
            }
            let r = self.records.get(&q.id).unwrap_or(&blank);
            let section = coverage.entry(&q.section).or_default();
            section.0 += usize::from(r.answered);
            section.1 += 1;
            if r.matches(filter, today) {
                pool.push((q, r))
            }
        }
        if matches!(filter, "last" | "last_all") {
            pool.sort_by_key(|(_, r)| {
                (
                    if r.last == Some(false) {
                        0
                    } else if r.unsure {
                        1
                    } else if r.saved {
                        2
                    } else {
                        3
                    },
                    std::cmp::Reverse(r.at),
                )
            });
        } else if filter == "due" {
            pool.sort_by_key(|(_, r)| r.due)
        } else if query.seed != 0 {
            let mut seed = query.seed;
            for i in (1..pool.len()).rev() {
                seed ^= seed << 13;
                seed ^= seed >> 17;
                seed ^= seed << 5;
                pool.swap(i, seed as usize % (i + 1));
            }
            match filter {
                "new_first" => pool.sort_by_key(|(_, r)| (r.answered, r.exposed)),
                "wrong_first" => pool.sort_by_key(|(_, r)| r.last != Some(false)),
                "remaining" => {
                    // A topic's projected coverage changes with each draw.
                    let mut queues: BTreeMap<&str, VecDeque<_>> = BTreeMap::new();
                    let mut later = Vec::new();
                    for (q, r) in pool.drain(..) {
                        if r.exposed {
                            later.push((q, r))
                        } else {
                            queues.entry(&q.section).or_default().push_back((q, r))
                        }
                    }
                    while let Some((&name, queue)) = queues
                        .iter_mut()
                        .filter(|(_, x)| !x.is_empty())
                        .min_by_key(|(k, _)| {
                            let (n, total) = coverage[*k];
                            n * 1_000_000 / total
                        })
                    {
                        pool.push(queue.pop_front().unwrap());
                        coverage.get_mut(name).unwrap().0 += 1;
                    }
                    pool.extend(later);
                }
                _ => {}
            }
        }
        pool.into_iter().map(|(q, _)| q.id.clone()).collect()
    }
}

#[cfg(test)]
mod tests;
