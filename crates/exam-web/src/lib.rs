use exam_core::{mock, Engine, Event, Question};
use wasm_bindgen::prelude::*;

// Keep the exam pool independent of personal progress and practice filtering.
#[wasm_bindgen]
pub struct ExamBank(Vec<Question>);

#[wasm_bindgen]
impl ExamBank {
    #[wasm_bindgen(constructor)]
    pub fn new(items: &str) -> Result<ExamBank, JsError> {
        Ok(ExamBank(serde_json::from_str(items)?))
    }
    pub fn draw(&self, licence: &str, date: &str, seed: u32) -> Result<String, JsError> {
        let paper = mock::draw(&self.0, licence, date, seed).map_err(|e| JsError::new(&e))?;
        Ok(serde_json::to_string(&paper)?)
    }
    pub fn score(&self, keys: &[u8], answers: &[u8]) -> Result<String, JsError> {
        let score = mock::score(keys, answers).map_err(|e| JsError::new(&e))?;
        Ok(serde_json::to_string(&score)?)
    }
}

#[wasm_bindgen]
pub struct Study(Engine);
#[wasm_bindgen]
impl Study {
    #[wasm_bindgen(constructor)]
    pub fn new(items: &str) -> Result<Study, JsError> {
        Ok(Study(Engine::new(serde_json::from_str(items)?)))
    }
    pub fn replay(&mut self, events: &str) -> Result<(), JsError> {
        self.0.replay(serde_json::from_str(events)?);
        Ok(())
    }
    pub fn record(&mut self, event: &str) -> Result<String, JsError> {
        let e: Event = serde_json::from_str(event)?;
        let item = e.item.clone();
        if !self.0.apply(e) {
            return Err(JsError::new("Invalid, obsolete or duplicate event"));
        }
        Ok(serde_json::to_string(&self.0.records[&item])?)
    }
    pub fn progress(&self) -> Result<String, JsError> {
        Ok(serde_json::to_string(&self.0.records)?)
    }
    pub fn related(&self, item: &str) -> Result<String, JsError> {
        Ok(serde_json::to_string(&self.0.related(item))?)
    }
    pub fn pool(&self, request: &str) -> Result<String, JsError> {
        Ok(serde_json::to_string(
            &self.0.select(&serde_json::from_str(request)?),
        )?)
    }
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen(start)]
pub fn mount() {
    use leptos::prelude::*;
    leptos::mount::mount_to_body(|| {
        view! {
            <a class="skip" id="skip" href="#content">"跳至內容"</a>
            <header><div class="wrap bar">
                <a href="#home" class="brand">
                    <img src="./mark.svg" width="46" height="46" alt=""/>
                    <span><b lang="zh-Hant">"雞駕久"</b><small lang="en">"GEDUI"</small></span>
                </a>
                <nav id="navigation"></nav>
                <div class="preferences">
                    <button id="licence" type="button" data-act="licence"></button>
                    <button id="language" type="button" data-act="language">"English"</button>
                </div>
            </div></header>
            <div class="wrap" id="message" role="status"></div>
            <main class="wrap" id="content" tabindex="-1"></main>
            <footer><div class="wrap" id="footer"></div></footer>
            <dialog id="dialog" aria-labelledby="dialog-title"></dialog>
        }
    });
}
