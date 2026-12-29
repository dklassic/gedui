//! Build a deterministic edition from accepted offline snapshots. No network access.
use exam_core::Question;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, HashSet},
    env, fs, io,
    path::{Component, Path},
};

type ImageDigest = [u8; 32];

fn hash_artwork(hash: &mut Sha256, [shared, zh, en]: [Option<ImageDigest>; 3]) {
    // Match the viewer's per-language fallback. Keep the published encoding
    // for no illustration or a single illustration shared by both languages.
    let zh = zh.or(shared);
    let en = en.or(shared);
    if zh == en {
        if let Some(digest) = zh {
            hash.update(digest);
        }
        return;
    }
    hash.update([u8::from(zh.is_some()), u8::from(en.is_some())]);
    for digest in [zh, en].into_iter().flatten() {
        hash.update(digest);
    }
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Explanation {
    rev: String,
    key: u8,
    version: u32,
    method: String,
    reviewer: String,
    checked: String,
    rule: Reference,
    #[serde(skip_serializing_if = "Option::is_none")]
    guidance: Option<Rule>,
    #[serde(skip_serializing_if = "Option::is_none")]
    warning: Option<Warning>,
    #[serde(rename = "correctedEnglish", skip_serializing_if = "Option::is_none")]
    corrected_english: Option<Translation>,
    zh: Rationale,
    en: Rationale,
    related: Vec<String>,
}

// With no applicable article, show the original question alongside guidance.
#[derive(Deserialize, Serialize)]
#[serde(untagged)]
enum Reference {
    Article(Rule),
    Source(Source),
}

#[derive(Deserialize, Serialize)]
enum Source {
    #[serde(rename = "officialQuestion")]
    OfficialQuestion,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Warning {
    zh: String,
    en: String,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Translation {
    q: String,
    choices: [String; 3],
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Rule {
    url: String,
    zh: String,
    en: String,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Rationale {
    why: String,
    mistakes: BTreeMap<String, String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    tip: Option<String>,
}

fn valid_review_date(date: &str) -> bool {
    let [y, m, d] = date.split('-').collect::<Vec<_>>()[..] else {
        return false;
    };
    if (y.len(), m.len(), d.len()) != (4, 2, 2)
        || ![y, m, d]
            .iter()
            .all(|s| s.bytes().all(|b| b.is_ascii_digit()))
    {
        return false;
    }
    let year = y.parse::<u32>().unwrap();
    let leap = year.is_multiple_of(400) || (year.is_multiple_of(4) && !year.is_multiple_of(100));
    let days = match m {
        "02" if leap => 29,
        "02" => 28,
        "04" | "06" | "09" | "11" => 30,
        "01" | "03" | "05" | "07" | "08" | "10" | "12" => 31,
        _ => 0,
    };
    year > 0 && (1..=days).contains(&d.parse::<u8>().unwrap())
}

fn valid_rule_url(url: &str) -> bool {
    let Some((code, article)) = url
        .strip_prefix("https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=")
        .and_then(|s| s.split_once("&flno="))
    else {
        return false;
    };
    code.len() == 8
        && code.as_bytes()[0].is_ascii_uppercase()
        && code[1..].bytes().all(|b| b.is_ascii_digit())
        && article.matches('-').count() <= 1
        && article
            .split('-')
            .all(|n| !n.is_empty() && !n.starts_with('0') && n.bytes().all(|b| b.is_ascii_digit()))
}

// Outside Taiwan government sites, approve only the exact hosts of reviewed sources.
const GUIDANCE_HOSTS: &[&str] = &[
    "assets.denso-am.eu",
    "cdn.powersports.honda.com",
    "cpr.heart.org",
    "drive.govt.nz",
    "highways.dot.gov",
    "manuals.toro.com",
    "medlineplus.gov",
    "middle-east.michelin.com",
    "mylicence.sa.gov.au",
    "openstax.org",
    "ownersmanual.hyundai.com",
    "szjj.sz.gov.cn",
    "tedb.ornl.gov",
    "tires.bridgestone.com",
    "ts.cpu.edu.tw",
    "tw.sym-global.com",
    "www.adac.de",
    "www.bremboparts.com",
    "www.bridgestone.com",
    "www.bridgestone.com.tw",
    "www.briggsandstratton.com",
    "www.continental-tires.com",
    "www.dmv.ca.gov",
    "www.energy.gov",
    "www.epa.gov",
    "www.epa.nsw.gov.au",
    "www.fhwa.dot.gov",
    "www.fordservicecontent.com",
    "www.gov.uk",
    "www.govinfo.gov",
    "www.hella.com",
    "www.mahle-aftermarket.com",
    "www.mann-filter.com",
    "www.mazdausa.com",
    "www.monroe.com",
    "www.ms-motorservice.com",
    "www.mvacf.org.tw",
    "www.nhtsa.gov",
    "www.nissanusa.com",
    "www.oregon.gov",
    "www.redcross.org",
    "www.sci.brooklyn.cuny.edu",
    "www.theaa.com",
    "www.trojanbattery.com",
    "www.txdot.gov",
    "www.usfa.fema.gov",
    "www.ux1.eiu.edu",
    "www.weather.gov",
    "www.yamaha-motor.com.tw",
];

fn valid_guidance_url(url: &str) -> bool {
    let Some((host, path)) = url.strip_prefix("https://").and_then(|s| s.split_once('/')) else {
        return false;
    };
    !path.is_empty()
        && !url.contains(char::is_whitespace)
        && host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
        && (host.ends_with(".gov.tw") || GUIDANCE_HOSTS.contains(&host))
}

impl Explanation {
    fn validate(&self, id: &str) -> Result<(), &'static str> {
        if self.version == 0
            || self.method.trim().is_empty()
            || self.reviewer.trim().is_empty()
            || !valid_review_date(&self.checked)
        {
            return Err("missing or invalid editorial provenance");
        }
        if let Reference::Article(rule) = &self.rule {
            if rule.zh.trim().is_empty() || rule.en.trim().is_empty() || !valid_rule_url(&rule.url)
            {
                return Err(
                    "expected bilingual rule citations and a Ministry of Justice article URL",
                );
            }
        }
        if self
            .warning
            .as_ref()
            .is_some_and(|w| w.zh.trim().is_empty() || w.en.trim().is_empty())
        {
            return Err("source warnings need both languages");
        }
        if let Some(guide) = &self.guidance {
            if guide.zh.trim().is_empty()
                || guide.en.trim().is_empty()
                || !valid_guidance_url(&guide.url)
            {
                return Err("expected bilingual guidance with a trusted HTTPS source");
            }
        } else if matches!(self.rule, Reference::Source(_)) {
            return Err("an official question also needs supporting guidance");
        }
        if let Some(text) = &self.corrected_english {
            if self.warning.is_none()
                || text.q.trim().is_empty()
                || text.choices.iter().any(|s| s.trim().is_empty())
            {
                return Err(
                    "a corrected translation needs a source warning, prompt and three choices",
                );
            }
        }
        if self.zh.tip.is_some() != self.en.tip.is_some() {
            return Err("memory aids need both languages");
        }
        for text in [&self.zh, &self.en] {
            if text.why.trim().is_empty() || text.tip.as_ref().is_some_and(|t| t.trim().is_empty())
            {
                return Err("empty explanation or memory aid");
            }
            if text.mistakes.len() != 2
                || (1..=3).any(|n| {
                    n != self.key
                        && text
                            .mistakes
                            .get(&n.to_string())
                            .is_none_or(|s| s.trim().is_empty())
                })
            {
                return Err("explain both incorrect choices and only those choices");
            }
        }
        let mut seen = HashSet::new();
        if self
            .related
            .iter()
            .any(|other| other == id || other.trim().is_empty() || !seen.insert(other))
        {
            return Err("expected distinct related question IDs other than the current item");
        }
        Ok(())
    }
}

fn active_explanations(
    questions: &[Question],
    drafts: BTreeMap<String, Value>,
) -> io::Result<BTreeMap<String, Explanation>> {
    let study: BTreeMap<_, _> = questions
        .iter()
        .filter(|q| q.section != "video" && !q.id.starts_with('V'))
        .map(|q| (q.id.as_str(), q))
        .collect();
    let mut active = BTreeMap::new();
    for (id, raw) in drafts {
        let Some(question) = study.get(id.as_str()) else {
            eprintln!("Omitting explanation for {id}: no active study question");
            continue;
        };
        if raw["rev"] != question.rev || raw["key"] != question.key {
            eprintln!("Omitting explanation for {id}: revision or answer key changed");
            continue;
        }
        let invalid = |reason| {
            io::Error::new(
                io::ErrorKind::InvalidData,
                format!("Explanation {id}: {reason}"),
            )
        };
        let entry: Explanation = serde_json::from_value(raw).map_err(|e| invalid(e.to_string()))?;
        entry.validate(&id).map_err(|e| invalid(e.to_owned()))?;
        active.insert(id, entry);
    }
    // A comparison needs both ends to have passed the same revision checks.
    let ids: HashSet<_> = active.keys().cloned().collect();
    for entry in active.values_mut() {
        entry.related.retain(|id| ids.contains(id));
    }
    Ok(active)
}

fn main() -> io::Result<()> {
    let out = env::args_os().nth(1).expect("usage: exam-data OUTPUT_DIR");
    let out = Path::new(&out);
    fs::create_dir_all(out)?;
    let edition: Value = serde_json::from_slice(&fs::read("data/edition.json")?)?;
    let mut all = Vec::new();
    let mut sources = BTreeMap::new();
    let mut ids = HashSet::new();
    let mut holds = BTreeMap::new();
    for (bank, letter) in [("car", "C"), ("moto", "M"), ("scenario", "S")] {
        let rows: Vec<Question> = serde_json::from_slice(&fs::read(format!("data/{bank}.json"))?)?;
        let refs: Vec<Value> =
            serde_json::from_slice(&fs::read(format!("data/{bank}-sources.json"))?)?;
        let held: Vec<Value> =
            serde_json::from_slice(&fs::read(format!("data/{bank}-holds.json"))?)?;
        assert_eq!(
            Some(rows.len() as u64),
            edition["included"][bank].as_u64(),
            "unreviewed inventory change in {bank}"
        );
        for lang in ["zh", "en"] {
            let mut total = 0;
            for src in refs.iter().filter(|s| s["language"] == lang) {
                assert!(src["url"].as_str().unwrap().starts_with("https://"));
                assert_eq!(src["sha256"].as_str().unwrap().len(), 64);
                total += src["count"].as_u64().unwrap();
            }
            assert_eq!(
                total,
                (rows.len() + held.len()) as u64,
                "unexpected {lang} inventory in {bank}"
            );
        }
        for row in &held {
            assert!(ids.insert(row["id"].as_str().unwrap().to_string()));
            assert!(!row["reason"].as_str().unwrap().is_empty());
        }
        holds.insert(bank, held);
        sources.insert(bank, refs);
        for mut q in rows {
            assert!(
                ids.insert(q.id.clone()) && q.valid(),
                "invalid or duplicate {}",
                q.id
            );
            let n = q.id.strip_prefix(letter).unwrap().parse::<u32>().unwrap();
            let printed = if bank == "scenario" && n > 60 {
                n - 60
            } else {
                n
            };
            assert!(
                n > 0
                    && n <= if bank == "scenario" {
                        120
                    } else if bank == "car" {
                        1090
                    } else {
                        808
                    }
            );
            assert_eq!(q.no, printed, "unexpected printed number for {}", q.id);
            q.section = match (bank, n) {
                ("scenario", _) => "scenario",
                ("car", 1..=424) | ("moto", 1..=480) => "attitude",
                ("car", 425..=654) | ("moto", 481..=572) => "yield",
                _ => "safety",
            }
            .into();
            // Page shifts alone should not invalidate past answers.
            let mut hash = Sha256::new();
            hash.update(serde_json::to_vec(&(
                &q.id,
                q.key,
                &q.zh.q,
                &q.zh.choices,
                &q.en.q,
                &q.en.choices,
            ))?);
            let mut artwork = [None; 3];
            for (slot, name) in artwork.iter_mut().zip([&q.image, &q.zh.image, &q.en.image]) {
                let Some(name) = name else { continue };
                let path = Path::new(name);
                assert!(
                    path.starts_with(bank)
                        && path.components().all(|p| matches!(p, Component::Normal(_)))
                );
                let bytes = fs::read(Path::new("data").join(path))?;
                assert!(
                    bytes.starts_with(b"\x89PNG")
                        || bytes.starts_with(&[0xff, 0xd8])
                        || bytes.starts_with(b"RIFF"),
                    "invalid image {name}"
                );
                *slot = Some(Sha256::digest(&bytes).into());
                fs::create_dir_all(out.join(path).parent().unwrap())?;
                fs::write(out.join(path), bytes)?;
            }
            hash_artwork(&mut hash, artwork);
            q.rev = format!("{:.24}", format!("{:x}", hash.finalize()));
            all.push(q);
        }
    }
    all.sort_by_key(|q| q.id.clone());
    // Editorial updates must never change the learning revision or enter a live exam.
    let explanations = active_explanations(
        &all,
        serde_json::from_slice(&fs::read("data/explanations.json")?)?,
    )?;
    let mut videos: Vec<Value> = serde_json::from_slice(&fs::read("data/video-references.json")?)?;
    let mut clip_ids = HashSet::new();
    for bank in ["car", "moto"] {
        let clips = videos
            .iter_mut()
            .filter(|v| v["licence"] == bank)
            .collect::<Vec<_>>();
        assert_eq!(clips.len() as u64, edition["video"][bank].as_u64().unwrap());
        for (i, v) in clips.into_iter().enumerate() {
            assert_eq!(v["no"], i + 1);
            let prefix = if bank == "car" { "VC" } else { "VM" };
            v["id"] = format!("{prefix}{:04}", i + 1).into();
            v["section"] = "video".into();
            let question: Question = serde_json::from_value(v.clone())?;
            assert!(question.valid() && ids.insert(question.id.clone()));
            assert!(clip_ids.insert(v["clip"].as_str().unwrap().to_owned()));
            // Changes to a prompt or its options matter even for identical footage.
            let content = json!([
                question.key,
                question.zh.q,
                question.zh.choices,
                question.en.q,
                question.en.choices,
                v["clip"]
            ]);
            v["rev"] = format!(
                "{:.24}",
                format!("{:x}", Sha256::digest(serde_json::to_vec(&content)?))
            )
            .into();
            assert!(v["url"]
                .as_str()
                .unwrap()
                .starts_with("https://space2.thb.gov.tw/"));
        }
    }
    assert_eq!(clip_ids.len(), videos.len());
    sources.insert(
        "video",
        serde_json::from_slice(&fs::read("data/video-sources.json")?)?,
    );
    let pack = json!({
        "edition": edition, "sources": sources, "questions": all, "holds": holds,
        "videos": videos, "explanations": explanations
    });
    let data = serde_json::to_vec(&pack)?;
    println!(
        "{} bilingual questions · {:x}",
        all.len(),
        Sha256::digest(&data)
    );
    fs::write(out.join("bank.json"), data)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn question(id: &str) -> Question {
        let body = json!({"q":"Question", "choices":["One","Two","Three"], "page":1});
        serde_json::from_value(json!({
            "id":id, "no":1, "rev":"a".repeat(24), "key":1, "zh":body, "en":body
        }))
        .unwrap()
    }

    fn draft() -> Value {
        json!({
            "key":1, "rev":"a".repeat(24), "version":1, "method":"Original", "reviewer":"Editor",
            "checked":"2026-12-29",
            "rule":{
                "url":"https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040013&flno=104",
                "zh":"第104條", "en":"Article 104"
            },
            "zh":{"why":"原因", "mistakes":{"2":"原因二","3":"原因三"}},
            "en":{"why":"Reason", "mistakes":{"2":"Second","3":"Third"}},
            "related":[]
        })
    }

    #[test]
    fn explanations_require_current_study_items_at_both_ends() {
        let mut questions = ["S0055", "C0153", "M0483", "M0500", "VC0001"].map(question);
        questions[2].rev = "b".repeat(24);
        questions[3].key = 2;
        questions[4].section = "video".into();
        let mut first = draft();
        first["related"] = json!(["M0483", "C0153", "M0500", "S0082", "VC0001"]);
        first["zh"]["tip"] = json!("記憶提示");
        first["en"]["tip"] = json!("Memory aid");
        let mut drafts = BTreeMap::new();
        for id in ["C0153", "M0483", "M0500", "S0082", "VC0001"] {
            drafts.insert(id.to_owned(), draft());
        }
        drafts.insert("S0055".into(), first.clone());
        let active = active_explanations(&questions, drafts).unwrap();
        first["related"] = json!(["C0153"]);
        assert_eq!(json!(active), json!({"C0153":draft(), "S0055":first}));
    }

    #[test]
    fn supplemental_guidance_requires_a_trusted_origin_and_both_labels() {
        let mut row = draft();
        row["guidance"] =
            json!({"en":"First aid", "zh":"急救", "url":"https://www.redcross.org/first-aid"});
        let valid = |row: &Value| {
            serde_json::from_value::<Explanation>(row.clone())
                .unwrap()
                .validate("M0042")
                .is_ok()
        };
        assert!(valid(&row));
        row["guidance"]["zh"] = json!(" ");
        assert!(!valid(&row));
        assert!(valid_guidance_url("https://www.motc.gov.tw/path?a=1"));
        assert!(valid_guidance_url(
            "https://www.mazdausa.com/manual.pdf#page=243"
        ));
        for url in [
            "http://www.motc.gov.tw/page",
            "https://www.redcross.org.example.org/page",
            "https://other.mazdausa.com/guide",
            "https://www.motc.gov.tw@other.org/page",
            "https://www.motc.gov.tw/",
        ] {
            assert!(!valid_guidance_url(url));
        }
    }

    #[test]
    fn official_question_references_and_warnings_are_explicit() {
        let mut row = draft();
        row["rule"] = json!("officialQuestion");
        row["warning"] = json!({"zh":"勘誤", "en":"Correction"});
        let package = |row: &Value| {
            active_explanations(
                &[question("S0055")],
                BTreeMap::from([("S0055".into(), row.clone())]),
            )
        };
        assert!(package(&row).is_err());
        row["guidance"] =
            json!({"en":"Rider safety", "zh":"騎乘安全", "url":"https://www.thb.gov.tw/safety"});
        assert_eq!(json!(package(&row).unwrap()["S0055"]), row);
        row["correctedEnglish"] = json!({"q":"New translation", "choices":["One","Two","Three"]});
        assert!(package(&row).is_ok());
        row["warning"] = Value::Null;
        assert!(package(&row).is_err());
        row["warning"] = json!({"zh":"勘誤", "en":"Correction"});
        row["correctedEnglish"]["choices"] = json!(["One", "Two"]);
        assert!(package(&row).is_err());
        row.as_object_mut().unwrap().remove("correctedEnglish");
        row["warning"]["en"] = json!(" ");
        assert!(package(&row).is_err());
        row["warning"] = json!({"en":"Correction"});
        assert!(package(&row).is_err());
        row.as_object_mut().unwrap().remove("warning");
        for rule in [json!("unknown"), Value::Null, json!({})] {
            row["rule"] = rule;
            assert!(package(&row).is_err());
        }
    }

    #[test]
    fn incomplete_or_untraceable_explanations_fail_packaging() {
        for (field, value) in [
            ("/version", json!(0)),
            ("/method", json!(" ")),
            ("/reviewer", Value::Null),
            ("/checked", json!("2026-02-29")),
            ("/checked", json!("2026-1-10")),
            ("/rule/en", json!("")),
            ("/rule/url", json!("https://example.org/LawClass/LawSingle.aspx?pcode=K0040013&flno=104")),
            ("/rule/url", json!("https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040013&flno=104&other=1")),
            ("/zh/why", json!(" ")),
            ("/en/mistakes", json!({"2":"Second"})),
            ("/zh/mistakes", json!({"1":"一","3":"三"})),
            ("/en/mistakes/3", json!(" ")),
            ("/related", json!(["S0055"])),
        ] {
            let mut row = draft();
            *row.pointer_mut(field).unwrap() = value;
            let drafts = BTreeMap::from([("S0055".into(), row)]);
            assert!(active_explanations(&[question("S0055")], drafts).is_err(), "{field}");
        }
        let mut row = draft();
        row["zh"]["tip"] = json!("記憶提示");
        let drafts = BTreeMap::from([("S0055".into(), row)]);
        assert!(active_explanations(&[question("S0055")], drafts).is_err());
        assert!(valid_review_date("2024-02-29"));
    }

    fn revision(artwork: [Option<ImageDigest>; 3]) -> ImageDigest {
        let mut hash = Sha256::new();
        hash_artwork(&mut hash, artwork);
        hash.finalize().into()
    }

    #[test]
    fn artwork_revisions_track_what_each_language_displays() {
        let a = Some([1; 32]);
        let b = Some([2; 32]);
        let shared = revision([a, None, None]);
        let zh_only = revision([None, a, None]);
        let en_only = revision([None, None, a]);
        assert_ne!(shared, zh_only);
        assert_ne!(shared, en_only);
        assert_ne!(zh_only, en_only);
        assert_ne!(revision([None, a, b]), revision([None, b, a]));
        assert_eq!(revision([a, None, b]), revision([None, a, b]));
        assert_eq!(revision([a, b, None]), revision([None, b, a]));
        assert_eq!(revision([None, a, a]), shared);
    }

    #[test]
    fn shared_and_absent_artwork_keep_published_revisions() {
        let digest = [1; 32];
        let shared: ImageDigest = Sha256::digest(digest).into();
        let absent: ImageDigest = Sha256::digest([]).into();
        assert_eq!(revision([Some(digest), None, None]), shared);
        assert_eq!(revision([None; 3]), absent);
    }
}
