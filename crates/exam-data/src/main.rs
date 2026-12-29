//! Build a deterministic edition from accepted offline snapshots. No network access.
use exam_core::Question;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, HashSet},
    env, fs, io,
    path::{Component, Path},
};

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
            assert!(
                total >= rows.len() as u64,
                "incomplete {lang} provenance in {bank}"
            );
        }
        if bank != "scenario" {
            let held: Vec<Value> =
                serde_json::from_slice(&fs::read(format!("data/{bank}-holds.json"))?)?;
            for row in &held {
                assert!(ids.insert(row["id"].as_str().unwrap().to_string()));
                assert!(!row["reason"].as_str().unwrap().is_empty());
            }
            assert_eq!(
                rows.len() + held.len(),
                refs[0]["count"].as_u64().unwrap() as usize
            );
            holds.insert(bank, held);
        }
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
            for name in [&q.image, &q.zh.image, &q.en.image].into_iter().flatten() {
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
                hash.update(Sha256::digest(&bytes));
                fs::create_dir_all(out.join(path).parent().unwrap())?;
                fs::write(out.join(path), bytes)?;
            }
            q.rev = format!("{:.24}", format!("{:x}", hash.finalize()));
            all.push(q);
        }
    }
    all.sort_by_key(|q| q.id.clone());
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
    let pack =
        json!({"edition":edition,"sources":sources,"questions":all,"holds":holds,"videos":videos});
    let data = serde_json::to_vec(&pack)?;
    println!(
        "{} bilingual questions · {:x}",
        all.len(),
        Sha256::digest(&data)
    );
    fs::write(out.join("bank.json"), data)
}
