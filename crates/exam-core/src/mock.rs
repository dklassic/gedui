//! Versioned mock profiles. The caller supplies the eligible edition, with
//! playable video IDs already restricted to distinct, verified local clips.
//! Inputs omit study history so the same seed and edition give the same paper.
use crate::Question;
use serde::Serialize;

const SIZE: usize = 50;
const POINTS: u8 = 2;
const PASS: u8 = 85;
const CAR_START: &str = "2026-06-30";
const MOTO_START: &str = "2026-01-30";

// THB's car reform requires speed and collision severity. Its overview also
// emphasizes pedestrian priority and intersection yielding. These IDs were
// checked against TC-00579 and TC-00578. Revisit them on a bank revision.
const COLLISION: &[&str] = &["C0316"];
const PEDESTRIAN: &[&str] = &[
    "C0447", "C0458", "C0465", "C0468", "C0472", "C0539", "C0557",
];
const JUNCTION: &[&str] = &["C0476", "C0482", "C0484", "C0510", "C0555", "C0639"];

#[derive(Debug, Serialize)]
pub struct Paper {
    pub ids: Vec<String>,
    pub profile: String,
    pub duration: u32,
    pub threshold: u8,
    pub points: u8,
    pub effective: String,
    pub sampler: u32,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct Score {
    pub points: u8,
    pub correct: u8,
    pub blank: u8,
    pub passed: bool,
}

/// Taiwan calendar dates arrive from the platform as YYYY-MM-DD. Only
/// compare strings after checking padding, separators and the day range.
fn valid_date(date: &str) -> bool {
    let bytes = date.as_bytes();
    if bytes.len() != 10
        || bytes.iter().enumerate().any(|(i, c)| match i {
            4 | 7 => *c != b'-',
            _ => !c.is_ascii_digit(),
        })
    {
        return false;
    }
    let year = date[..4].parse::<u32>().unwrap();
    let month = date[5..7].parse::<u8>().unwrap();
    let day = date[8..].parse::<u8>().unwrap();
    let limit = match month {
        2 if year.is_multiple_of(400) || (year.is_multiple_of(4) && !year.is_multiple_of(100)) => {
            29
        }
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        1..=12 => 31,
        _ => 0,
    };
    (1..=limit).contains(&day)
}

// SplitMix64 with a fixed-width state for reproducible draws on Wasm and native.
struct Rng(u64);
impl Rng {
    fn below(&mut self, n: usize) -> usize {
        let n = n as u64;
        loop {
            self.0 = self.0.wrapping_add(0x9e3779b97f4a7c15);
            let mut z = self.0;
            z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
            z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
            z ^= z >> 31;
            if z >= n.wrapping_neg() % n {
                return (z % n) as usize;
            }
        }
    }

    fn shuffle(&mut self, ids: &mut [String]) {
        for i in (1..ids.len()).rev() {
            ids.swap(i, self.below(i + 1));
        }
    }

    fn take(
        &mut self,
        pool: &mut Vec<&Question>,
        output: &mut Vec<String>,
        count: usize,
        label: &str,
        accepts: impl Fn(&Question) -> bool,
    ) -> Result<(), String> {
        // Partition the remaining pool in-place. The tail contains every
        // candidate for this quota and swap_remove consumes exactly one ID.
        let mut start = 0;
        for i in 0..pool.len() {
            if !accepts(pool[i]) {
                pool.swap(start, i);
                start += 1;
            }
        }
        if pool.len() - start < count {
            return Err(format!("Insufficient eligible questions for {label}"));
        }
        for _ in 0..count {
            let slot = start + self.below(pool.len() - start);
            let question = pool.swap_remove(slot);
            if !question.valid() {
                return Err(format!("Incomplete or invalid question {}", question.id));
            }
            output.push(question.id.clone());
        }
        Ok(())
    }
}

/// Creates a complete, ordered paper or fails before the exam clock starts.
/// The public MVDIS simulator presents videos first, then motorcycle scenarios.
/// Each ID references the unmodified, published order of its three choices.
pub fn draw(questions: &[Question], licence: &str, date: &str, seed: u32) -> Result<Paper, String> {
    let (effective, video_count) = match licence {
        "car" => (CAR_START, 5),
        "moto" => (MOTO_START, 10),
        _ => return Err("Unknown licence".into()),
    };
    if !valid_date(date) || date < effective {
        return Err("No supported exam profile for this date".into());
    }
    let mut pool: Vec<_> = questions
        .iter()
        .filter(|q| q.licence() == licence)
        .collect();
    pool.sort_unstable_by(|a, b| a.id.cmp(&b.id));
    if pool.windows(2).any(|w| w[0].id == w[1].id) {
        return Err("Duplicate question ID".into());
    }
    let mut ids = Vec::with_capacity(SIZE);
    let mut rng = Rng(u64::from(seed));
    let video_prefix = if licence == "car" { "VC" } else { "VM" };
    rng.take(&mut pool, &mut ids, video_count, "hazard videos", |q| {
        q.section == "video" && q.id.starts_with(video_prefix)
    })?;
    if licence == "car" {
        // The reviewed publications do not specify exact weights for the
        // 45 regular questions. Our approximation reserves three concepts,
        // samples 42 more uniformly, and shuffles all 45 together.
        for (label, group) in [
            ("collision speed", COLLISION),
            ("pedestrian priority", PEDESTRIAN),
            ("junction yielding", JUNCTION),
        ] {
            rng.take(&mut pool, &mut ids, 1, label, |q| {
                group.contains(&q.id.as_str())
            })?;
        }
        rng.take(&mut pool, &mut ids, 42, "car main bank", |q| {
            q.id.starts_with('C') && matches!(q.section.as_str(), "attitude" | "yield" | "safety")
        })?;
        rng.shuffle(&mut ids[5..]);
    } else {
        rng.take(&mut pool, &mut ids, 5, "scenarios", |q| {
            q.section == "scenario" && q.id.starts_with('S')
        })?;
        for (section, n) in [("attitude", 12), ("yield", 12), ("safety", 11)] {
            rng.take(&mut pool, &mut ids, n, section, |q| {
                q.section == section && q.id.starts_with('M')
            })?;
        }
        rng.shuffle(&mut ids[15..]);
    }
    debug_assert_eq!(ids.len(), SIZE);
    Ok(Paper {
        ids,
        profile: format!("{licence}-{effective}"),
        duration: 30 * 60,
        threshold: PASS,
        points: POINTS,
        effective: effective.into(),
        sampler: 1,
    })
}

/// Grade final, acknowledged choices only. Zero denotes an unanswered item.
pub fn score(keys: &[u8], answers: &[u8]) -> Result<Score, String> {
    if keys.len() != SIZE
        || answers.len() != SIZE
        || keys.iter().any(|k| !(1..=3).contains(k))
        || answers.iter().any(|a| *a > 3)
    {
        return Err("Expected 50 keys (1–3) and 50 answers (0–3)".into());
    }
    let correct = keys.iter().zip(answers).filter(|(k, a)| k == a).count() as u8;
    let blank = answers.iter().filter(|a| **a == 0).count() as u8;
    let points = correct * POINTS;
    Ok(Score {
        points,
        correct,
        blank,
        passed: points >= PASS,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::{HashMap, HashSet};

    fn edition() -> Vec<Question> {
        let mut questions = Vec::new();
        for source in [
            include_str!("../../../data/car.json"),
            include_str!("../../../data/moto.json"),
            include_str!("../../../data/scenario.json"),
        ] {
            questions.extend(serde_json::from_str::<Vec<Question>>(source).unwrap());
        }
        for q in &mut questions {
            let section = match (q.id.as_bytes()[0], q.no) {
                (b'C', 1..=424) => "attitude",
                (b'C', 425..=654) => "yield",
                (b'C', _) => "safety",
                (b'S', _) => "scenario",
                _ => continue,
            };
            q.section = section.into();
        }
        let videos: Vec<serde_json::Value> =
            serde_json::from_str(include_str!("../../../data/video-references.json")).unwrap();
        for mut v in videos {
            let prefix = if v["licence"] == "car" { "VC" } else { "VM" };
            v["id"] = format!("{prefix}{:04}", v["no"].as_u64().unwrap()).into();
            v["section"] = "video".into();
            questions.push(serde_json::from_value(v).unwrap());
        }
        questions
    }

    #[test]
    fn thousand_seeds_preserve_licence_order_quotas_and_inclusion() {
        let pool = edition();
        let sections: HashMap<_, _> = pool
            .iter()
            .map(|q| (q.id.as_str(), q.section.as_str()))
            .collect();
        let mut sampled = HashSet::new();
        for seed in 0..1000 {
            let car = draw(&pool, "car", CAR_START, seed).unwrap();
            let moto = draw(&pool, "moto", MOTO_START, seed).unwrap();
            for paper in [&car, &moto] {
                assert_eq!(paper.ids.len(), 50);
                assert_eq!(paper.ids.iter().collect::<HashSet<_>>().len(), 50);
                assert_eq!(
                    (paper.duration, paper.threshold, paper.points),
                    (1800, 85, 2)
                );
                sampled.extend(paper.ids.iter().filter(|id| id.starts_with('V')).cloned());
            }
            assert!(car.ids[..5].iter().all(|id| id.starts_with("VC")));
            assert!(car.ids[5..].iter().all(|id| id.starts_with('C')));
            for group in [COLLISION, PEDESTRIAN, JUNCTION] {
                assert!(car.ids[5..].iter().any(|id| group.contains(&id.as_str())));
            }
            assert!(moto.ids[..10].iter().all(|id| id.starts_with("VM")));
            assert!(moto.ids[10..15].iter().all(|id| id.starts_with('S')));
            assert!(moto.ids[15..].iter().all(|id| id.starts_with('M')));
            for (chapter, n) in [("attitude", 12), ("yield", 12), ("safety", 11)] {
                assert_eq!(
                    moto.ids[15..]
                        .iter()
                        .filter(|id| sections[id.as_str()] == chapter)
                        .count(),
                    n
                );
            }
        }
        // No catalogue video is restricted to a hard-coded front subset.
        assert_eq!(sampled.len(), 136);
    }

    #[test]
    fn sampler_is_order_independent_and_accepts_minimal_video_pack() {
        let mut pool = edition();
        pool.retain(|q| q.section != "video" || q.no <= if q.licence() == "car" { 5 } else { 10 });
        for licence in ["car", "moto"] {
            let first = draw(&pool, licence, "2028-02-29", u32::MAX).unwrap();
            pool.reverse();
            let same = draw(&pool, licence, "2026-12-29", u32::MAX).unwrap();
            assert_eq!(first.ids, same.ids);
            assert_ne!(
                first.ids,
                draw(&pool, licence, "2026-12-29", 0).unwrap().ids
            );
        }
    }

    #[test]
    fn incomplete_or_duplicate_pools_cannot_produce_a_short_test() {
        let pool = edition();
        for (licence, section) in [
            ("moto", "video"),
            ("moto", "scenario"),
            ("moto", "attitude"),
            ("moto", "yield"),
            ("moto", "safety"),
            ("car", "video"),
        ] {
            let subset = pool
                .iter()
                .filter(|q| q.section != section || q.no < 3)
                .cloned()
                .collect::<Vec<_>>();
            assert!(draw(&subset, licence, CAR_START, 0).is_err());
        }
        for missing in [COLLISION, PEDESTRIAN, JUNCTION] {
            let subset = pool
                .iter()
                .filter(|q| !missing.contains(&q.id.as_str()))
                .cloned()
                .collect::<Vec<_>>();
            assert!(draw(&subset, "car", CAR_START, 0).is_err());
        }
        let mut invalid = pool;
        invalid.push(invalid[0].clone());
        assert!(draw(&invalid, "car", CAR_START, 0).is_err());
        invalid.pop();
        invalid.iter_mut().find(|q| q.id == "C0316").unwrap().key = 0;
        assert!(draw(&invalid, "car", CAR_START, 0).is_err());
    }

    #[test]
    fn reform_dates_and_invalid_inputs() {
        let pool = edition();
        for (licence, date) in [
            ("car", "2026-06-29"),
            ("moto", "2026-01-29"),
            ("bus", CAR_START),
            ("moto", "2027-02-29"),
            ("car", "2026-06-31"),
            ("car", "2026-6-30"),
            ("car", "2026-13-01"),
            ("car", "2026-00-00"),
            ("car", "2026-12-29Z"),
            ("moto", ""),
        ] {
            assert!(draw(&pool, licence, date, 42).is_err());
        }
    }

    #[test]
    fn blanks_and_the_first_passing_even_score() {
        let keys = [3; 50];
        let mut answers = [0; 50];
        assert_eq!(
            score(&keys, &answers).unwrap(),
            Score {
                points: 0,
                correct: 0,
                blank: 50,
                passed: false
            }
        );
        answers[..42].fill(3);
        answers[49] = 1;
        assert_eq!(
            score(&keys, &answers).unwrap(),
            Score {
                points: 84,
                correct: 42,
                blank: 7,
                passed: false
            }
        );
        answers[42] = 3;
        assert_eq!(
            score(&keys, &answers).unwrap(),
            Score {
                points: 86,
                correct: 43,
                blank: 6,
                passed: true
            }
        );
        assert_eq!(score(&keys, &keys).unwrap().points, 100);
        assert!(score(&keys[..49], &answers).is_err());
        assert!(score(&keys, &answers[..49]).is_err());
        assert!(score(&[0; 50], &answers).is_err());
        assert!(score(&keys, &[4; 50]).is_err());
    }
}
