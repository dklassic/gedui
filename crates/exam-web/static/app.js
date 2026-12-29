import { createExam } from "./exam.js";
import init, { Study } from "./pkg/exam_web.js";
import * as storage from "./storage.js";
import { icon } from "./icons.js";

const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const defaults = () => ({
  lang: "zh",
  licence: "car",
  events: [],
  sessions: {},
  lastLook: {},
  history: [],
  exam: null,
  exams: [],
  dates: {},
  tips: true,
  archived: {},
  theme: "auto",
  question: "auto",
});
const emptyCatalog = () => ({ search: "", topic: "all", filter: "all", page: 0 });
let state = defaults(),
  pack,
  engine,
  records = {},
  items = {},
  videos = [];
let offline = "loading",
  storageError = "",
  pending = [],
  catalog = emptyCatalog(),
  setup,
  demo,
  timed,
  pendingExams = [];
const t = (zh, en) => (state.lang === "en" ? en : zh);
const car = () => state.licence === "car";
const licence = () => state.licence;
const title = () => (car() ? t("普通小型車", "Passenger car") : t("普通重型機車", "Motorcycle"));
const questionLang = () => (state.question === "auto" ? state.lang : state.question);
const today = () => new Date(Date.now() + 28800000).toISOString().slice(0, 10);
const fmtDate = (ms) =>
  new Date(ms).toLocaleString(state.lang === "en" ? "en-GB" : "zh-TW", {
    timeZone: "Asia/Taipei",
    dateStyle: "short",
    timeStyle: "short",
  });
const rec = (id) => records[id] || {};
const session = () => state.sessions[licence()];
function pool(filter = "all", topic = "all", search = "", seed = 0) {
  // Editorial coverage is independent of the engine's learning records.
  const editorial = filter === "explained" || filter === "source_notes";
  const query = { licence: licence(), filter: editorial ? "all" : filter, topic, search, seed, now: Date.now() };
  const ids = JSON.parse(engine.pool(JSON.stringify(query)));
  if (filter === "source_notes") return ids.filter((id) => explanationFor(items[id])?.warning);
  return editorial ? ids.filter((id) => explanationFor(items[id])) : ids;
}
function button(action, label, cls = "", value = "", attrs = "") {
  return `<button type="button" data-act="${action}" data-value="${esc(value)}" class="${cls}" ${attrs}>${label}</button>`;
}
const link = (route, label, cls = "") => `<a class="${cls}" href="#${route}">${label}</a>`;
const ext = (href, label) =>
  `<a href="${esc(href)}" target="_blank" rel="noreferrer">${esc(label)} ${icon("open")}</a>`;
const count = (n) => t(`${n} 題`, `${n} question${n === 1 ? "" : "s"}`);
const opt = (value, label, selected) =>
  `<option value="${value}" ${value === selected ? "selected" : ""}>${esc(label)}</option>`;
const select = (id, options, value) =>
  `<select id="${id}">${Object.entries(options)
    .map(([v, l]) => opt(v, l, value))
    .join("")}</select>`;
const heading = (name, aside = "") => `<div class="heading"><h1>${name}</h1>${aside}</div>`;
const installTitle = () => t("加入手機主畫面", "Add to your home screen");
const pill = (label, cls = "") => `<span class="pill ${cls}">${label}</span>`;
const filterNames = () => ({
  all: t("全部題目", "All questions"),
  explained: t("附詳解", "With explanations"),
  source_notes: t("題庫提醒", "Source notes"),
  remaining: t("尚未作答", "Unanswered"),
  fresh: t("只練新題", "Fresh only"),
  wrong: t("上次答錯", "Last answer wrong"),
  unsure: t("不確定", "Unsure"),
  saved: t("已收藏", "Saved"),
  due: t("今日到期", "Due now"),
  revealed: t("看過解答，尚未作答", "Revealed only"),
  missed: t("曾經答錯", "All past misses"),
});
const chapters = () => ({
  attitude: [t("正確觀念與態度", "Rules & attitudes"), "shield"],
  yield: [t("主動停讓文化", "Yielding & right of way"), "yield"],
  safety: [t("安全駕駛能力", "Safe driving"), "wheel"],
  ...(car() ? {} : { scenario: [t("情境選擇題", "Illustrated scenarios"), "sign"] }),
});
const topics = () => ({
  all: t("所有主題", "All topics"),
  ...Object.fromEntries(Object.entries(chapters()).map(([k, [label]]) => [k, label])),
  images: t("圖示與標誌", "Signs & illustrations"),
  signals: t("號誌與手勢", "Signals & gestures"),
  parking: t("停車", "Parking"),
  speed: t("速度管理", "Speed"),
  penalties: t("罰則與期限", "Penalties & time limits"),
});
function progress(ids) {
  const stats = ids.map(rec);
  const done = stats.filter((r) => r.answered).length;
  const pct = ids.length ? Math.floor((done * 100) / ids.length) : 0;
  return {
    done,
    pct,
    left: ids.length - done,
    total: ids.length,
    first: stats.filter((r) => r.first != null).length,
    right: stats.filter((r) => r.first === true).length,
    assisted: stats.filter((r) => r.answered && r.first == null).length,
  };
}
function persist() {
  if (storageError) return;
  storage.write(state).catch((err) => {
    storageError = err.message;
    showStorage();
  });
}
function showStorage() {
  $("#message").textContent = storageError
    ? storageError === "conflict"
      ? t(
          "另一個分頁已變更進度。請先匯出備份，再重新載入。",
          "Progress changed in another tab. Export a backup, then reload.",
        )
      : t(
          "無法儲存進度，本次練習僅暫存。請匯出備份。",
          "Temporary session. Storage unavailable. Export a backup before leaving.",
        )
    : "";
}
function event(id, type, fields = {}) {
  const e = {
    item: id,
    type,
    rev: items[id].rev,
    id: crypto.randomUUID(),
    at: Math.max(Date.now(), (state.events.at(-1)?.at || 0) + 1),
    ...fields,
  };
  records[id] = JSON.parse(engine.record(JSON.stringify(e)));
  state.events.push(e);
  if (type === "reveal" || type === "glance") Object.assign(state, reconcileSessions());
}
function replay(events = state.events) {
  events.sort((a, b) => a.at - b.at || (a.id > b.id ? 1 : a.id < b.id ? -1 : 0));
  engine.replay(JSON.stringify(events));
  state.events = events;
  records = JSON.parse(engine.progress());
}
function withReceipt(history, licence, { mode, choices, ids, revs, lang }) {
  return [{ at: Date.now(), licence, mode, choices, ids, revs, lang }, ...history].slice(0, 50);
}
// Imports, mock submissions and reading can change eligibility while a drill is paused.
// Keep the completed prefix, including open feedback. Stage mock changes before committing.
function reconcileSessions(grades = []) {
  const sessions = { ...state.sessions };
  let history = state.history;
  const graded = new Map(grades.map(({ item, rev }) => [item, rev]));
  for (const [key, s] of Object.entries(sessions)) {
    if (!s.ids.length) {
      delete sessions[key];
      continue;
    }
    if (s.finished || !["remaining", "fresh"].includes(s.filter)) continue;
    const keep = s.ids.map((id, i) => {
      if (i < s.index || (s.open && i === s.index)) return true;
      const r = rec(id);
      return graded.get(id) !== s.revs[i] && !r.answered && (s.filter !== "fresh" || !r.exposed);
    });
    if (keep.every(Boolean)) continue;
    const ids = s.ids.filter((_, i) => keep[i]);
    if (!ids.length) {
      delete sessions[key];
      continue;
    }
    const revs = s.revs.filter((_, i) => keep[i]);
    const updated = { ...s, ids, revs, finished: s.index >= ids.length };
    if (!keep[s.index]) {
      updated.selected = null;
      updated.unsure = false;
    }
    if (updated.finished) {
      updated.index = ids.length - 1;
      history = withReceipt(history, key, updated);
    }
    sessions[key] = updated;
  }
  return { sessions, history };
}
function dialog(label, body) {
  const d = $("#dialog");
  d.innerHTML = `<div class="heading"><h2 id="dialog-title">${label}</h2>${button("close", icon("close"), "icon", "", `aria-label="${t("關閉", "Close")}"`)}</div><div class="dialog-inner">${body}</div>`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
const close = () => $("#dialog").close();
function go(route) {
  close();
  if (location.hash === "#" + route) render(true);
  else location.hash = route;
}
const status = () =>
  offline === "ready"
    ? t("可離線使用", "Ready offline")
    : offline === "stale"
      ? t("新版已下載", "Update ready")
      : offline === "error"
        ? t("離線下載失敗", "Offline unavailable")
        : t("準備離線資料中", "Preparing offline");
function statusBadge() {
  return button(
    "status",
    icon(offline === "ready" ? "offline" : "download") + `<span data-offline>${status()}</span>`,
    "quiet offline",
    "",
    `data-status="${offline}"`,
  );
}
function updateStatus(value) {
  offline = value;
  if ($("#exam-media")) timed.refresh();
  document.querySelectorAll("[data-offline]").forEach((el) => (el.textContent = status()));
  document.querySelectorAll(".offline").forEach((el) => {
    el.dataset.status = value;
    el.querySelector(".ico").outerHTML = icon(value === "ready" ? "offline" : "download");
  });
}
async function install() {
  if (!("serviceWorker" in navigator)) return updateStatus("error");
  try {
    const registration = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
    const check = () => {
      if (registration.waiting && navigator.serviceWorker.controller) return updateStatus("stale");
      if (registration.active && navigator.serviceWorker.controller) updateStatus("ready");
    };
    const track = () => {
      const w = registration.installing;
      w?.addEventListener("statechange", () => {
        if (w.state === "redundant" && !registration.active) updateStatus("error");
        else check();
      });
    };
    registration.addEventListener("updatefound", track);
    navigator.serviceWorker.addEventListener("controllerchange", check);
    track();
    check();
    if (!registration.installing && !registration.active) await registration.update();
  } catch {
    updateStatus("error");
  }
}
function applyTheme() {
  document.documentElement.dataset.theme =
    state.theme === "auto"
      ? matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : state.theme;
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(
    document.documentElement,
  ).backgroundColor;
}
function header(page) {
  document.documentElement.lang = t("zh-Hant-TW", "en");
  document.title = t("雞駕久—台灣考駕照", "GEDUI - Taiwan Driver License Mocking Test");
  $('meta[name="application-name"]').content = t("雞駕久", "GEDUI");
  $('meta[name="apple-mobile-web-app-title"]').content = t("雞駕久", "GEDUI");
  $(".brand").title = document.title;
  applyTheme();
  $("#skip").textContent = t("跳至內容", "Skip to content");
  $("#licence").innerHTML =
    icon(licence()) + `<span>${car() ? t("汽車", "Car") : t("機車", "Moto")}</span>` + icon("down");
  $("#language").innerHTML = icon("world") + t("English", "繁中");
  const nav = $("#navigation");
  nav.setAttribute("aria-label", t("主選單", "Navigation"));
  nav.innerHTML = [
    ["home", t("首頁", "Home")],
    ["bank", t("題庫", "Bank")],
    ["test", t("模擬考", "Mock exam")],
    ["review", t("複習", "Review")],
  ]
    .map(
      ([k, label]) =>
        `<a href="#${k}" ${page === k ? 'aria-current="page"' : ""}><span class="nav-symbol">${icon(k === "bank" ? "book" : k)}</span>${label}</a>`,
    )
    .join("");
  $("#footer").innerHTML =
    link("install", icon("download") + installTitle()) +
    link("sources", icon("book") + t("題庫與來源", "Sources & edition")) +
    link("settings", icon("gear") + t("設定與備份", "Settings & backup")) +
    `<small>
      <span class="app-credit">${esc(document.title)} <span>${t("命名", "Named by")} ${ext("https://github.com/rschiang", "@rschiang")}</span></span>
      ${t("獨立練習工具 · 題目來源：交通部公路局", "Independent study tool · Questions from the Highway Bureau, Taiwan")}
    </small>`;
  showStorage();
}
function home() {
  const p = progress(pool()),
    due = pool("due").length,
    last = pool("last").length,
    s = session(),
    fresh = pool("fresh").length;
  const has = s && !s.finished;
  const exam = state.dates[licence()];
  const soon = exam && [today(), new Date(Date.now() + 115200000).toISOString().slice(0, 10)].includes(exam);
  const filter = due ? "due" : p.left ? "remaining" : "mixed";
  const n = Math.min(10, due || p.left || p.total);
  const deckLabel = due
    ? t("到期複習", "Due for review")
    : p.left
      ? t("新題優先", "New first")
      : t("混合練習", "Mixed practice");
  const shortcut = (symbol, label, detail) =>
    `<span class="tool-icon">${icon(symbol)}</span><span class="tool-label">${label}</span><small>${detail}</small>${icon("next")}`;
  const setLabel = has
    ? t(`第 ${s.index + 1} / ${s.ids.length} 題`, `${s.index + 1} of ${s.ids.length}`)
    : count(n);
  const bankProgress = t("題庫進度", "Bank progress");
  const fraction = p.total ? (p.done * 100) / p.total : 0;
  return `<article class="home">
    <section class="first practice-card ${licence()}">
      <div class="practice-copy">
        <h1>${t(title() + "筆試", car() ? "Car practice" : "Motorcycle practice")}</h1>
        <div class="daily">
          ${has ? `<span>${modeTitle(s)}</span>` : due ? "" : `<span class="today">${t("今日練習", "Today’s set")}</span>`}
          <span>${setLabel}</span>
          ${has ? "" : `<span>${deckLabel}</span>`}
        </div>
      </div>
      <div class="practice-actions">
        ${has ? link("study", t("繼續練習", "Resume") + icon("arrow"), "btn primary") : button("quick", t("開始練習", "Start practice") + icon("arrow"), "primary", filter)}
        ${button("setup", icon("settings") + t("自訂練習", "Custom set"), "", "new_first")}
      </div>
    </section>
    <div class="dashboard">
      <section class="panel coverage">
        <div class="row between">
          <h2>${bankProgress}</h2>
          ${p.left ? button("setup", t("刷完剩餘", "Finish the bank") + icon("arrow"), "text", "remaining") : link("review", t("查看複習重點", "Review gaps") + icon("arrow"))}
        </div>
        <div class="summary">
          <strong class="pct" role="progressbar" aria-label="${bankProgress}" aria-valuenow="${p.done}" aria-valuemax="${p.total}" style="--completed: ${fraction}%">${p.done && !p.pct ? "&lt;1" : p.pct}%</strong>
          <div>
            <p>${t(`已作答 ${p.done} / ${p.total} 題`, `${p.done} of ${p.total} answered · ${p.left} left`)}</p>
            <div class="breakdown-counts">
              <small>${t(`新題 ${fresh}`, `${fresh} fresh`)}</small>
              <small>${t(`已看解答 ${p.left - fresh}`, `${p.left - fresh} revealed`)}</small>
            </div>
          </div>
        </div>
        <div class="chapters">${Object.entries(chapters())
          .map(([key, [label, ico]]) => {
            const group = progress(pool("all", key));
            return button(
              "chapter",
              icon(ico) + `<span>${label}</span><small>${group.done} / ${group.total}</small>` + icon("next"),
              "chapter",
              key,
            );
          })
          .join("")}</div>
      </section>
      <section class="panel tools">
        <h2>${t("學習捷徑", "Shortcuts")}</h2>
        <div class="shortcuts">
          ${button("last", shortcut("flash", t("考前速讀", "Last look") + (last ? " · " + last : ""), soon ? exam : t("快速回顧，不計分", "Unscored review")), "tool" + (soon ? " accent" : ""))}
          ${link("compare", shortcut("compare", t("易混淆題", "Mix-ups"), t("並排比較相似題", "Compare similar questions")), "tool")}
          ${link("review", shortcut("save", t("收藏與錯題", "Review list"), t("複習收藏、錯題與猜題", "Saves, mistakes & guesses")), "tool")}
          ${link("test", shortcut("test", t("考前準備", "Exam prep"), t("計時模擬考與影片", "Timed exams & videos")), "tool")}
        </div>
      </section>
    </div>
    <div class="edition">${statusBadge()}${link("sources", icon("calendar") + t("題庫核對", "Bank checked") + " " + pack.edition.checked)}</div>
  </article>`;
}
function modeTitle(s) {
  return {
    practice: t("練習", "Practice"),
    recall: t("默背", "Recall"),
    last: t("考前速讀", "Last look"),
    browse: t("讀題", "Reading"),
  }[s.mode];
}
function tags(id) {
  const r = rec(id);
  return [
    r.saved && pill(t("收藏", "Saved"), "saved"),
    r.unsure && pill(t("不確定", "Unsure"), "amber"),
    r.last === false && pill(t("答錯", "Wrong"), "rust"),
    r.last === true && pill(t("答對", "Correct"), "success"),
    !r.answered && r.exposed && pill(t("已看解答", "Revealed"), "amber"),
  ]
    .filter(Boolean)
    .join(" ");
}
function thumb(q, lang) {
  const path = q[lang].image || q.image;
  return path ? `<img class="thumb" src="./data/${esc(path)}" alt="" loading="lazy">` : "";
}
function listRows(ids, action = "read") {
  const lang = questionLang();
  return ids
    .map((id) => {
      const q = items[id];
      return button(
        action,
        thumb(q, lang) +
          `<span class="snippet"><small>${id} ${tags(id)}</small><span>${esc(q[lang].q)}</span></span>${icon("next")}`,
        "item",
        id,
      );
    })
    .join("");
}
function bank() {
  return `<article class="bank">${heading(t("題庫", "Question bank"), link("compare", icon("compare") + t("易混淆題", "Common mix-ups")))}
    <div class="browse-grid">
      <form id="filters" class="panel stack">
        <h2>${title()}</h2>
        ${state.reading?.[licence()] ? link("read", icon("book") + t("接續閱讀", "Resume reading") + " · " + state.reading[licence()].ids[state.reading[licence()].index]) : ""}
        <label class="search">${icon("search")}<input type="search" id="query" aria-label="${t("搜尋題目", "Find questions")}" placeholder="${t("輸入題號、標誌或關鍵字", "ID or keyword")}" maxlength="100" value="${esc(catalog.search)}"></label>
        <label>${t("主題", "Topic")}${select("topic", topics(), catalog.topic)}</label>
        <label>${t("練習範圍", "Selection")}${select("filter", filterNames(), catalog.filter)}</label>
        <div id="filtered-action" class="stack"></div>
        ${button("reset", t("重設篩選", "Clear filters"), "text")}
      </form>
      <section id="results" class="panel"></section>
    </div></article>`;
}
function filtered() {
  const { filter, topic, search } = catalog;
  return pool(filter, topic, search);
}
function results() {
  const ids = filtered(),
    total = ids.length;
  const page = (catalog.page = Math.max(0, Math.min(catalog.page, Math.ceil(total / 12) - 1)));
  $('#filters [data-act="reset"]').disabled = !catalog.search && catalog.topic === "all" && catalog.filter === "all";
  $("#filtered-action").innerHTML = button(
    "filtered",
    icon("wheel") + t("練習這些題目", "Practise this selection"),
    "primary",
    "",
    total ? "" : "disabled",
  );
  $("#results").innerHTML =
    `<div class="row between"><h2 aria-live="polite">${count(total)}</h2><small>${total ? `${page * 12 + 1}–${Math.min(page * 12 + 12, total)}` : ""}</small></div>
    ${total ? listRows(ids.slice(page * 12, page * 12 + 12)) : `<p>${t("沒有符合的題目，請調整範圍或關鍵字。", "No matches. Change the filters or search.")}</p>`}
    ${
      total > 12
        ? `<div class="row between lower">${button("page", icon("back") + t("上一頁", "Previous"), "", -1, page ? "" : "disabled")}${page + 1} / ${Math.ceil(total / 12)}
      ${button("page", t("下一頁", "Next") + icon("next"), "", 1, (page + 1) * 12 >= total ? "disabled" : "")}</div>`
        : ""
    }`;
}

function configure(filter = "new_first", topic = "all", search = "") {
  setup = { filter, topic, search };
  const last = filter === "last";
  const previous = state.lastLook[licence()];
  const resume = previous && !previous.finished;
  if (last && !pool("last_all").length) {
    return dialog(
      t("考前速讀", "Last look"),
      `<div class="stack">
        <p>${t("收藏、答錯或標記不確定的題目會出現在這裡。", "Saved, missed and unsure questions will appear here.")}</p>
        ${resume ? link("last-look", t("接續上次速讀", "Continue last look"), "btn primary") : ""}
        ${link("bank", icon("book") + t("瀏覽題庫", "Browse questions"), "btn")}
        ${link("compare", icon("compare") + t("易混淆題", "Common mix-ups"), "btn")}
      </div>`,
    );
  }
  const range = last
    ? {
        last: t("答錯、不確定與收藏", "Wrong, unsure & saved"),
        last_all: t("另含曾經答錯", "Include resolved misses"),
      }
    : {
        ...filterNames(),
        new_first: t("新題優先", "New first"),
        wrong_first: t("錯題優先", "Wrong first"),
        mixed: t("隨機混合", "Random mix"),
      };
  const quantities = {
    5: count(5),
    10: count(10),
    20: count(20),
    all: t("全部", "All"),
    custom: t("自訂", "Custom"),
  };
  dialog(
    last ? t("考前速讀", "Last look") : t("自訂練習", "Custom practice"),
    `<form class="stack" id="setup">
    ${
      last
        ? `<p>${t("快速回顧，不更改成績和下次複習日。", "Quick recall keeps your scores and review dates intact.")}</p>
    ${resume ? link("last-look", t("接續上次速讀", "Continue last look"), "btn") : ""}`
        : `<label>${t("主題", "Topic")}${select("setup-topic", topics(), topic)}</label>`
    }
    ${search ? `<p>${t("搜尋", "Search")} · ${esc(search)}</p>` : ""}
    <label>${t("範圍", "Selection")}${select("range", range, filter)}</label>
    ${last ? "" : `<label>${t("方式", "Mode")}${select("mode", { practice: t("作答練習", "Answer questions"), recall: t("默背（翻卡）", "Recall cards") }, "practice")}</label>`}
    <label>${t("題目語言", "Question language")}${select("set-lang", { zh: "繁體中文", en: "English" }, questionLang())}</label>
    <label>${t("題數", "Length")}${select("quantity", quantities, "10")}</label>
    <input hidden type="number" id="custom" aria-label="${t("自訂題數", "Custom count")}" min="1" max="2000" value="15">
    <div id="pool-count" aria-live="polite"></div>
    <button type="submit" class="primary" id="launch"></button>
  </form>`,
  );
  sizeSetup();
}
function sizeSetup() {
  setup.filter = $("#range").value;
  setup.topic = $("#setup-topic")?.value || "all";
  setup.mode = $("#mode")?.value || "last";
  const length = $("#quantity").value;
  $("#custom").hidden = length !== "custom";
  $("#custom").disabled = length !== "custom";
  const available = pool(setup.filter, setup.topic, setup.search).length;
  setup.n = Math.min(
    available,
    length === "all" ? available : length === "custom" ? Number($("#custom").value) : Number(length),
  );
  $("#pool-count").innerHTML =
    t(`符合 ${available} 題`, `${available} match`) +
    (available
      ? ""
      : `<p>${t("試試其他範圍，或先看看易混淆題。", "Choose another selection or try a comparison.")} ${link("compare", t("易混淆題", "Common mix-ups"))}</p>`);
  $("#launch").textContent = t("開始", "Start") + " · " + count(setup.n);
  $("#launch").disabled = !Number.isInteger(setup.n) || setup.n < 1;
}
function startSet({
  filter = "all",
  topic = "all",
  search = "",
  n = 10,
  mode = "practice",
  lang = questionLang(),
  ids,
}) {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
  ids = ids || pool(filter, topic, search, seed).slice(0, n);
  if (!ids.length) return configure(filter);
  const s = {
    ids,
    mode,
    lang,
    filter,
    index: 0,
    choices: [],
    reasons: {},
    opened: Date.now(),
    revs: ids.map((id) => items[id].rev),
  };
  if (mode === "last")
    for (const id of ids) {
      const r = rec(id);
      s.reasons[id] = [
        r.last === false ? "wrong" : r.misses ? "missed" : "",
        r.unsure ? "unsure" : "",
        r.saved ? "saved" : "",
      ].filter(Boolean);
    }
  // Reading and Last look have independent bookmarks, separate from the drill.
  if (mode === "last") {
    state.lastLook[licence()] = s;
    persist();
    go("last-look");
    return;
  }
  if (mode === "browse") {
    state.reading ??= {};
    state.reading[licence()] = s;
    if (state.autoReveal) reveal(s);
    persist();
    go("read");
    return;
  }
  if (session() && !session().finished) {
    setup = { waiting: s };
    dialog(
      t("已有未完成的練習", "Set in progress"),
      `<p>${t("開始新練習會結束這一組，已作答的紀錄會保留。", "A new set closes your current one. Your answers are kept.")}</p>
    <div class="stack">${link("study", t("繼續原練習", "Resume set"), "btn primary")}${button("replace", t("開始新練習", "Start new set"))}</div>`,
    );
  } else activate(s);
}
function activate(s) {
  state.sessions[licence()] = s;
  persist();
  go("study");
}
function current() {
  if (location.hash === "#last-look") return state.lastLook[licence()];
  return location.hash === "#read" ? state.reading?.[licence()] : session();
}
function reveal(s) {
  const id = s.ids[s.index];
  if (s.open) return;
  s.open = true;
  event(id, s.mode === "last" ? "glance" : "reveal");
}
function next(s, step = 1) {
  if (s.index + step >= s.ids.length) {
    if (s.mode === "browse") {
      go("bank");
      return;
    }
    if (!s.finished) {
      s.finished = true;
      state.history = withReceipt(state.history, licence(), s);
    }
  } else {
    s.index = Math.max(0, s.index + step);
    s.selected = null;
    s.open = false;
    s.unsure = false;
    s.both = false;
    if (s.mode === "browse" && state.autoReveal) reveal(s);
  }
  persist();
  render(true);
}
// A comparison depends on both wordings, keys and illustrations. Recheck
// its note and mnemonic before enabling it for a changed question.
const pairRevisions = {
  C0466: "62f3f28301104cfc705a6132",
  C0562: "2bf287d5ba1e7971b9ef5aaa",
  M0501: "6076e8b23f3ccef064cd9a16",
  M0500: "91801a41ab5452c4e83f849e",
  C0125: "3d27346e3adb7342bfc54459",
  C0126: "b018e46134ad9d89596e0db0",
  C0002: "30909bf07faa5b60b2e60789",
  C0003: "033f26eb3aa03f1c0250c7ea",
  S0048: "d41081dab9aeca496a28e252",
  S0049: "9171c97dae1a621ac483afb6",
  M0699: "bffff4335a38bac2106b952c",
  M0700: "bd4c5486ed95c94604e1ddb1",
};
function pairs() {
  return [
    {
      ids: car() ? ["C0466", "C0562"] : ["M0501", "M0500"],
      name: t("閃光紅燈與閃光黃燈", "Flashing red or yellow?"),
      note: t(
        "閃紅燈須先停車，讓幹道車先行，確認安全再開。閃黃燈警告你減速接近，小心通過。",
        "At flashing red, stop first and yield to main-road traffic before proceeding safely. Flashing yellow warns you to slow down and proceed cautiously.",
      ),
      tip: t("紅先停，黃慢行。", "Red stops. Yellow slows."),
      law: "https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=211",
    },
    ...(car()
      ? [
          {
            ids: ["C0125", "C0126"],
            name: t("路邊黃線與紅線", "Yellow and red curb markings"),
            note: t(
              "先看路緣實線顏色。黃線標示禁止停車，紅線標示禁止臨時停車。判斷時也要查看現場標誌。",
              "Check the curb line first. Yellow indicates no parking. Red indicates no stopping. Also check posted signs.",
            ),
            tip: t("紅線連臨停也禁。", "Red includes brief stops."),
          },
          {
            ids: ["C0002", "C0003"],
            name: t("禁止超車與禁止會車", "Passing and oncoming traffic"),
            note: t(
              "分清楚是要超越同方向車輛，還是和對向車輛交會。",
              "Is the other vehicle travelling in your direction or approaching from the opposite direction?",
            ),
            tip: t(
              "同向超，對向會。",
              "Passing is about the same direction. Meeting is about opposing directions.",
            ),
          },
        ]
      : [
          {
            ids: ["S0048", "S0049"],
            name: t("巷口反射鏡與左轉", "Visibility and permission to turn"),
            note: t(
              "兩張圖相同，問題不同。反射鏡幫助觀察巷道來車，能看見巷口不代表可以左轉。",
              "The same image asks two different things. A mirror helps you see oncoming traffic in the alley. It does not grant permission to turn.",
            ),
            tip: t("看得清，不等於能轉。", "Seeing a turn does not make it legal."),
          },
          {
            ids: ["M0699", "M0700"],
            name: t("右彎與左彎", "Bend direction"),
            note: t(
              "從箭頭下方向上看，分辨道路往右或往左彎。",
              "Follow the arrow from the bottom to see which direction the road bends.",
            ),
            tip: t("由下往上讀。", "Read from bottom to top."),
          },
        ]),
  ].filter(({ ids }) => ids.every((id) => items[id] && items[id].rev === pairRevisions[id]));
}
function comparison(pair) {
  return `<h3>${pair.name}</h3><p>${pair.note}</p>
  <p class="tip" ${state.tips ? "" : "hidden"}>${t("記憶提示", "Memory aid")} · ${pair.tip}</p>
  ${pair.law ? ext(pair.law, t("設置規則第 211 條", "Signals, Article 211")) : ""}
  ${pair.ids.includes("C0125") ? [168, 169].map((n) => ext("https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040014&flno=" + n, t("設置規則第 " + n + " 條", "Markings, Article " + n))).join(" · ") : ""}`;
}
// A stored paper can include the old wording and key. Only the current
// edition's matching study revision may use its editorial explanation.
function explanationFor(q) {
  if (!q) return;
  const current = items[q.id];
  if (current && current.rev === q.rev && current.key === q.key) return matchingRow(q);
}
function matchingRow(q) {
  const row = pack.explanations?.[q.id];
  if (row && row.rev === q.rev && row.key === q.key) return row;
}
// Give search, study and newly drawn papers the same text. Preserve the
// source pages, image, learning revision and key from the original record.
function studyQuestion(q) {
  const corrected = matchingRow(q)?.correctedEnglish;
  return corrected ? { ...q, en: { ...q.en, ...corrected } } : q;
}
function reportButton(q, lang) {
  return button("report", t("建立勘誤資料", "Prepare correction"), "text", q.id, `data-lang="${lang}"`);
}
function rationale(q, lang, selected, { both = false, receipt = false, paired = false } = {}) {
  const row = explanationFor(q);
  if (!row) return "";
  const other = lang === "zh" ? "en" : "zh";
  const wrong = selected && selected !== q.key;
  const choices = [1, 2, 3].filter((n) => n !== q.key && n !== selected);
  function copy(language) {
    const { why, mistakes, tip } = row[language];
    const label = (zh, en) => (language === "zh" ? zh : en);
    const mistake = (n) => `<p class="mistake" data-choice="${n}">
      <strong>${n === selected ? label(`你選的 ${n}`, `Your choice · ${n}`) : label(`選項 ${n}`, `Choice ${n}`)}</strong>
      ${esc(mistakes[n])}</p>`;
    return `<div class="reason" lang="${language}">
      <h3>${row.warning ? label("題庫答案", "Official key") + " · " + q.key : label(`為什麼選 ${q.key}？`, `Why is ${q.key} correct?`)}</h3>
      ${row.warning ? `<p class="source-warning"><strong>${row.correctedEnglish
        ? label("已修正英文譯文", "English translation corrected")
        : label("題庫提醒", "Source note")}</strong> ${esc(row.warning[language])}</p>` : ""}
      <p>${esc(why)}</p>
      ${wrong ? mistake(selected) : ""}
      <details><summary>${row.warning ? label("其他選項", "Other choices") : wrong
        ? label(`選項 ${choices[0]} 錯在哪裡？`, `Why is ${choices[0]} wrong?`)
        : label("其他選項錯在哪裡？", "Why are the other choices wrong?")}</summary>
      ${choices.map(mistake).join("")}</details>
      ${state.tips && tip && !paired ? `<p class="tip"><strong>${label("記憶提示", "Memory aid")}</strong> ${esc(tip)}</p>` : ""}
    </div>`;
  }
  const translation = receipt || paired
    ? `<details class="translation"><summary>${other === "zh" ? "中文詳解" : "Explanation in English"}</summary>${copy(other)}</details>`
    : both ? copy(other) : "";
  return `<section class="rationale" data-id="${esc(q.id)}">
    <small>${t("雞駕久 · AI 生成詳解", "GEDUI · AI-generated explanation")}</small>
    ${copy(lang)}
    ${translation}
    <div class="references">
    ${row.rule !== "officialQuestion" ? ext(row.rule.url, row.rule[lang]) : ""}
    ${row.guidance ? ext(row.guidance.url, row.guidance[lang]) : ""}
    ${receipt || row.rule === "officialQuestion" ? source(items[q.id], lang) : ""}
    ${receipt ? reportButton(q, lang) : ""}</div>
  </section>`;
}
function illustration(q, lang) {
  const path = q[lang].image || q.image;
  return path
    ? button(
        "zoom",
        `<img src="./data/${esc(path)}" alt="${t("第", "Question ")}${q.no} ${t("題附圖，放大", "illustration, enlarge")}">${icon("zoom")}`,
        "illustration " + (q.section === "scenario" ? "scene" : ""),
        path,
        `data-question="${esc(q.id)}"`,
      )
    : "";
}
function source(q, lang) {
  const bank = q.id[0] === "S" ? "scenario" : q.id[0] === "C" ? "car" : "moto";
  const refs = pack.sources[bank].filter((s) => s.language === lang);
  const ref = refs[refs.length === 2 && Number(q.id.slice(1)) > 60 ? 1 : 0];
  return ext(
    ref.url + "#page=" + q[lang].page,
    `${ref.id} · ${t("第 " + q[lang].page + " 頁", "p. " + q[lang].page)} · #${q.no}`,
  );
}
function markButton(id) {
  return button("save", icon("save") + t("收藏", "Save"), "toggle", id, `aria-pressed="${!!rec(id).saved}"`);
}
function choiceList(q, lang) {
  return `<ol lang="${lang}">${q[lang].choices.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`;
}
function related(q, lang, pair) {
  const curated = new Set(pair?.ids);
  for (const id of explanationFor(q)?.related || []) {
    if (explanationFor(items[id])) curated.add(id);
  }
  const matches = new Set([...curated, ...JSON.parse(engine.related(q.id))]);
  matches.delete(q.id);
  const rows = [...matches].slice(0, 2);
  if (!rows.length) return "";
  return `<details class="similar"><summary>${t("比較相似題", "Compare similar questions")}</summary>
    ${pair && explanationFor(q) ? `<p>${pair.note}</p>` : ""}
    <small>${t("展開題目會顯示答案，並在該駕照的題庫記為看過。", "Opening a card reveals its answer and marks it as seen for that licence.")}</small>
    ${rows
      .map(
        (id) => `<details class="related" data-id="${id}" data-lang="${lang}">
      <summary>${thumb(items[id], lang)} ${id.startsWith("C") ? t("汽車", "Car") : t("機車", "Moto")} ${id} · ${curated.has(id) ? t("相關主題", "Related topic") : t("相似用詞", "Similar wording")}<br>${esc(items[id][lang].q)}</summary>
      <div></div></details>`,
      )
      .join("")}</details>`;
}
function revealRelated(el) {
  const { id, lang } = el.dataset,
    q = items[id];
  if (!rec(id).answered && !rec(id).exposed) {
    event(id, current().mode === "last" ? "glance" : "reveal");
    persist();
  }
  el.querySelector("div").innerHTML = `<div class="stack">
    ${illustration(q, lang)}${choiceList(q, lang)}
    ${explanationFor(q)?.warning ? "" : `<strong>${t("正確答案", "Answer key")} · ${q.key}</strong>`}
    ${rationale(q, lang, null, { both: current().both })}${explanationFor(q)?.rule === "officialQuestion" ? "" : source(q, lang)}${markButton(id)}</div>`;
}

function study() {
  const s = current();
  if (!s) return home();
  if (s.finished) return receipt(s);
  const id = s.ids[s.index],
    q = items[id],
    r = rec(id),
    lang = s.lang,
    other = lang === "zh" ? "en" : "zh";
  const grade = s.mode === "practice",
    browse = s.mode === "browse",
    last = s.mode === "last";
  const pair = pairs().find((pair) => pair.ids.includes(id));
  const flagged = s.open && explanationFor(q)?.warning;
  const label = flagged ? t("題庫答案", "Official key") : t("正確答案", "Answer key");
  const final = s.index === s.ids.length - 1;
  const forward = button(
    "next",
    (final ? (browse ? t("回題庫", "Back to bank") : t("完成練習", "Finish")) : t("下一題", "Next")) +
      icon("arrow"),
    "primary",
  );
  const action = grade
    ? button("confirm", t("確認答案", "Check answer"), "primary", "", s.selected ? "" : "disabled")
    : button("reveal", icon("eye") + t("看解答", "Reveal answer"), "primary");
  return `<article class="panel practice">
    ${heading(modeTitle(s) + `<small>${title()}</small>`, link(browse ? "bank" : "home", icon("close") + t("稍後繼續", "Pause"), "quiet"))}
    <div class="study-grid">
      <section class="work">
        <div class="row between"><strong>${s.index + 1} / ${s.ids.length}</strong><small>${chapters()[q.section][0]} · ${id}</small></div>
        <progress value="${s.index + 1}" max="${s.ids.length}" aria-label="${t("練習進度", "Set progress")}"></progress>
        ${last ? `<div>${(s.reasons[id] || []).map((k) => pill(filterNames()[k], { saved: "saved", wrong: "rust", unsure: "amber" }[k])).join(" ")}</div>` : ""}
        <div class="study-question">${illustration(q, lang)}
        <div class="study-text"><h2 class="prompt" lang="${lang}">${esc(q[lang].q)}</h2>
        ${!s.open && explanationFor(q)?.warning ? `<small class="source-notice">${t("題庫原文有疑義或適用條件，作答後請看題庫提醒。", "The source needs clarification. Check the note after answering.")}</small>` : ""}
        ${s.open && s.both ? `<p lang="${other}">${esc(q[other].q)}</p>` : ""}
        <div class="options">${q[lang].choices
          .map((choice, i) => {
            const n = i + 1,
              selected = s.selected === n;
            const cls = s.open
              ? n === q.key
                ? "correct"
                : selected
                  ? "wrong"
                  : ""
              : selected
                ? "chosen"
                : "";
            return button(
              "choice",
              `<b>${n}</b><span lang="${lang}">${esc(choice)}${s.open && s.both ? `<small lang="${other}">${esc(q[other].choices[i])}</small>` : ""}</span>${s.open && cls ? icon(n === q.key ? "check" : "close") : ""}`,
              "choice " + cls,
              n,
              s.open || !grade ? "disabled" : `aria-pressed="${selected}"`,
            );
          })
          .join("")}</div>
        </div></div>
        <div class="answerbar">${markButton(id)}
          ${!last ? button("unsure", icon("unsure") + t("不確定", "Unsure"), "toggle", id, `aria-pressed="${grade && !s.open ? !!s.unsure : !!r.unsure}"`) : ""}
          ${s.open ? forward : action}
        </div>
        ${
          browse
            ? `<div class="row between">${button("prev", icon("back") + t("上一題", "Previous"), "text", "", s.index ? "" : "disabled")}
          <label class="inline"><input id="auto" type="checkbox" ${state.autoReveal ? "checked" : ""}>${t("自動顯示解答", "Reveal by default")}</label>
          ${!s.open ? button("next", t("跳過", "Skip") + icon("arrow"), "text") : ""}</div>`
            : ""
        }
      </section>
      ${s.open ? `<aside class="tint stack" id="feedback">
          <div role="status"><h2 class="${flagged ? "caution" : grade && s.selected !== q.key ? "error" : ""}">${grade && !flagged ? (s.selected === q.key ? t("答對了", "Correct") : t("答錯了", "Incorrect")) : label}</h2>
          <p><strong>${grade && !flagged ? label + " · " : ""}${q.key}</strong>　${flagged ? t("請參閱下方題庫提醒", "See the source note below") : esc(q[lang].choices[q.key - 1])}</p>
          ${s.unsure ? `<p>${t("已加入不確定清單", "Marked unsure")}</p>` : ""}</div>
          <div class="study-tools">
            ${button("both", icon("compare") + t("中英對照", "Compare languages"), "toggle", "", `aria-pressed="${!!s.both}"`)}
            ${button("note", icon("note") + t("私人筆記", "Private note"), "", id)}
          </div>
          ${r.note ? `<p class="note">${esc(r.note)}</p>` : ""}
          ${rationale(q, lang, s.selected, { both: s.both }) || (pair ? comparison(pair) : "")}
          ${related(q, lang, pair)}
          <details><summary>${t("官方原文與勘誤", "Official wording & corrections")}</summary>
          <p>${source(q, "zh")}</p><p>${source(q, "en")}</p>
          ${reportButton(q, lang)}</details>
        </aside>` : ""}
    </div></article>`;
}
function receipt(s) {
  const graded = s.mode === "practice";
  const errors = s.choices.filter((c) => !c.correct).map((c) => c.id);
  const unique = s.choices.filter((c) => c.first).length;
  return `<section class="panel">${heading(t("本組完成", "Set complete"), title())}
    <div class="split">
      <div class="tint stack"><h2>${modeTitle(s)}</h2>
        <div class="big">${graded ? s.choices.length - errors.length + " / " + s.ids.length : count(s.ids.length)}</div>
        <p>${graded ? t(`首次作答 ${unique} 題 · 重複 ${s.ids.length - unique} 題`, `${unique} first answers · ${s.ids.length - unique} repeats`) : t("本組不計分。", "Unscored set.")}</p>
        ${link("home", t("回首頁", "Home"), "btn primary")}
        ${errors.length ? button("errors", t("只重練錯題", "Retry missed questions")) : ""}
        ${button("repeat", t("重新練習本組", "Replay set"))}
        ${link("settings", t("備份本次進度", "Back up progress"))}
      </div><div><h2>${t("本組題目", "Questions")}</h2>
        ${resultList(s)}</div></div></section>`;
}
function resultList(s) {
  return s.ids
    .map((id, i) => {
      const c = s.choices[i],
        stale = items[id]?.rev !== s.revs[i];
      return `<div class="result">${stale ? esc(id) : button("single", id, "text", id)}
      ${stale ? pill(t("舊版", "Older edition")) : ""}
      ${c ? pill(`${c.choice} → ${c.key}`, c.correct ? "success" : "rust") : ""} ${stale ? "" : tags(id)}</div>`;
    })
    .join("");
}
function review() {
  const p = progress(pool());
  const symbols = {
    due: "calendar",
    wrong: "miss",
    unsure: "unsure",
    saved: "save",
    revealed: "eye",
    missed: "review",
  };
  const last = pool("last").length;
  const active = session() && !session().finished;
  return `<article class="review">${heading(t("複習", "Review"), title())}
    <div class="split"><section class="panel stack">
      <h2>${t("複習清單", "Your review list")}</h2>
      ${button("last", icon("flash") + t("考前速讀", "Last look") + " · " + last, last ? "primary" : "")}
      <small>${t("合併答錯、不確定與收藏，不重複出題。", "Misses, guesses and saves, without repeats.")}</small>
      <div>${Object.keys(symbols)
        .map((k) => {
          const n = pool(k).length;
          return button(
            "review-group",
            `${icon(symbols[k])}<span>${filterNames()[k]}</span><b>${n}</b>${icon("next")}`,
            "chapter",
            k,
            n ? "" : "disabled",
          );
        })
        .join("")}</div>
      ${link("compare", icon("compare") + t("易混淆題", "Common mix-ups"))}
    </section><section class="panel stack">
      <h2>${t("首次獨立作答", "First unaided answers")}</h2>
      <div class="attempts">
        <strong class="big">${p.first ? Math.floor((100 * p.right) / p.first) + "%" : "—"}</strong>
        <span>${t(`答對 ${p.right} / ${p.first} · 先看解答 ${p.assisted} 題`, `${p.right} of ${p.first} correct · ${p.assisted} assisted`)}</span>
      </div>
      <h2>${t("最近練習", "Recent sets")}</h2>
      ${
        state.history
          .filter((h) => h.licence === licence())
          .map(
            (h) =>
              `<details><summary>${fmtDate(h.at)} · ${modeTitle(h)} · ${count(h.ids.length)}</summary>${resultList(h)}</details>`,
          )
          .join("") || `<small>${t("還沒有完成的練習。", "No completed sets yet.")}</small>`
      }
      ${active ? link("study", t("繼續練習", "Resume set") + icon("arrow"), "btn") : !p.done ? button("quick", t("開始練習", "Start practice") + icon("arrow"), "primary", "remaining") : ""}
    </section></div></article>`;
}
function compare() {
  const explained = pool("explained").length;
  return `<article class="panel">${heading(t("易混淆題", "Common mix-ups"), title())}
    <section class="pad stack"><p>${t("對照兩個容易混淆的情境。展開後會顯示答案並記為看過。", "Compare a pair. Opening it reveals the answers and records exposure.")}</p>
    ${pairs()
      .map(
        (pair, i) =>
          `<details class="pair" data-pair="${i}"><summary>${pair.name} · ${pair.ids.join(" / ")}</summary><div></div></details>`,
      )
      .join("")}
    <label class="inline"><input type="checkbox" id="tips" ${state.tips ? "checked" : ""}>${t("顯示記憶提示", "Show memory aids")}</label>
    ${explained ? button("review-group", icon("book") + t("查看附詳解的題目", "Browse questions with explanations") + " · " + count(explained), "", "explained") : ""}
    </section></article>`;
}
function openPair(details) {
  const pair = pairs()[Number(details.dataset.pair)];
  const lang = questionLang();
  details.querySelector("div").innerHTML = `<div class="two">${pair.ids
    .map((id) => {
      const q = items[id];
      if (!rec(id).answered && !rec(id).exposed) event(id, "reveal");
      const reason = rationale(q, lang, null, { paired: true });
      return `<aside class="tint stack">${illustration(q, lang)}<p>${esc(q[lang].q)}</p>
      <strong>${q.key} · ${esc(q[lang].choices[q.key - 1])}</strong>
      ${reason ? `<details class="breakdown"><summary>${t("選項與詳解", "Choices and explanation")}</summary>${choiceList(q, lang)}${reason}</details>` : ""}
      ${source(q, lang)}${markButton(id)}</aside>`;
    })
    .join(
      "",
    )}</div>${comparison(pair)}${button("pair", t("練習這兩題", "Practise this pair"), "primary", details.dataset.pair)}`;
  persist();
}

function mock() {
  const clips = videos.filter((v) => v.licence === licence());
  return `<article class="mock">${heading(t("模擬考", "Mock exam"), title())}
    <div class="split">${timed.setup()}<section class="panel stack exam-links">
      <h2>${t("熟悉操作", "Try the controls")}</h2>
      ${button("demo", icon("test") + t("試用三題 · 不計分", "Try 3 unscored questions"), "btn")}
      ${link("clips", icon("play") + t(`公路局影片題索引（${clips.length} 題）`, `Official video index (${clips.length})`), "btn")}
      <h2>${t("官方服務", "Government services")}</h2>
      <small>${t("需連線 · 連結核對", "Online · Checked")} ${pack.edition.checked}</small>
      ${ext("https://www.mvdis.gov.tw/m3-simulator-drv/", t("筆試線上模擬考", "Official exam simulator"))}
      ${car() ? "" : ext("https://hpt.thb.gov.tw/", t("機車危險感知教育平台", "Motorcycle hazard education"))}
      ${ext("https://www.mvdis.gov.tw/m3-emv-trn/exm/locations", t("考照預約報名", "Book a test"))}
      <small>${t("在這裡練習不會完成政府的教育或預約程序。", "Local practice cannot complete official education or registration.")}</small>
    </section></div>${timed.history()}</article>`;
}
function clips() {
  const lang = questionLang();
  return `<article class="panel">${heading(t("影片題索引", "Video index"), link("test", t("回模擬考", "Mock exam")))}
    <section class="pad stack"><p>${t("下載影片後可離線觀看。此處僅供查閱，不計入練習。", "Watch downloaded clips offline or open the original source. This index is unscored.")}</p>
    ${videos
      .filter((v) => v.licence === licence())
      .map(
        (v) => `<details><summary>${v.no} · ${esc(v[lang].q)}</summary>
      ${button("exam-clip", t("離線播放", "Play offline"), "", v.id)}
      ${ext(v.url, t("開啟官方影片", "View official clip") + " " + v.clip)}
      <ol>${v[lang].choices.map((c) => `<li>${esc(c)}</li>`).join("")}</ol>
      <details><summary>${t("看解答", "Answer key")}</summary>${v.key}</details>
    </details>`,
      )
      .join("")}</section></article>`;
}
function walkthrough() {
  // Original, unscored prompts about the controls themselves.
  const cases = [
    [
      t("想稍後再看這題，要用哪個功能？", "Which action marks an item for later?"),
      [t("標記", "Flag"), t("交卷", "Submit"), t("離開", "Exit")],
      1,
    ],
    [
      t("哪個功能可以結束這次操作練習？", "What closes the walkthrough?"),
      [t("下一題", "Next"), t("交卷", "Submit"), t("標記", "Flag")],
      2,
    ],
    [
      t("如何跳回第一題？", "How do you return to the first question?"),
      [t("交卷", "Submit"), t("重新整理", "Reload"), t("點選題號 1", "Select number 1")],
      3,
    ],
  ];
  const { i, flags, choices, done } = demo;
  const [q, options] = cases[i];
  return `<article class="panel">${heading(t("操作練習 · 不計分", "Walkthrough · Unscored"), link("test", t("離開", "Exit")))}
    <div class="pad stack">
    ${
      done
        ? cases
            .map(
              ([prompt, opts, key], n) =>
                `<div class="result"><span>${prompt}</span>${choices[n] ? opts[choices[n] - 1] : t("未作答", "Blank")} → ${opts[key - 1]}</div>`,
            )
            .join("") + link("test", t("完成", "Done"), "btn primary")
        : `
    <div class="row">${cases.map((_, n) => button("jump", n + 1 + (flags[n] ? " ⚑" : "") + (choices[n] ? " ✓" : ""), i === n ? "primary" : "", n)).join("")}</div>
    <h2>${q}</h2>
    ${options.map((o, n) => button("demo-choice", o, "choice " + (choices[i] === n + 1 ? "chosen" : ""), n + 1)).join("")}
    <div class="row">${button("flag", t("標記", "Flag"), "toggle", "", `aria-pressed="${!!flags[i]}"`)}
      ${button("jump", t("下一題", "Next"), "", (i + 1) % 3)}
      ${button("hand-in", t("交卷", "Submit"), "primary")}</div>`
    }
    </div></article>`;
}
function sources() {
  const bank = licence();
  const refs = [
    ...pack.sources[bank],
    ...(car() ? [] : pack.sources.scenario),
    ...pack.sources.video.filter((v) => v.id.startsWith(car() ? "TC" : "NTM")),
  ];
  const held = car() ? pack.holds.car : [...pack.holds.moto, ...pack.holds.scenario];
  return `<article class="panel">${heading(t("題庫與來源", "Sources & edition"), statusBadge())}
    <div class="split">
      <section class="tint stack"><h2>${title()} · ${t("練習版", "Preview")}</h2>
        <strong>${count(pool().length)} · ${pack.edition.checked}</strong>
        <p>${t(
          `主題庫收錄 ${pack.edition.included[bank]} 題${car() ? "" : `，另收錄 ${pack.edition.included.scenario} 題情境題`}。未收錄 ${held.length} 題待核對或重複題，另有 ${pack.edition.video[bank]} 題可在模擬考頁面下載影片。`,
          `Includes ${pack.edition.included[bank]} main questions${car() ? "" : ` and ${pack.edition.included.scenario} scenarios`}. Excludes ${held.length} duplicate or disputed items. Another ${pack.edition.video[bank]} video questions are available in timed exams.`,
        )}</p>
        <details><summary>${t("暫不收錄的題號", "Excluded questions")}</summary>
          <ul>${held.map((h) => `<li>${esc(h.id)} · <span lang="en">${esc(h.reason)}</span></li>`).join("")}</ul></details>
        <p>${t("依公路局中英文 PDF 整理，重排選項與題幹的版面，部分圖示題補上閱讀提示。已比對答案位置，部分英文誤譯已修正，答題後可查看題庫提醒。實際考試以官方公告為準。", "Adapted from official Chinese and English PDFs. The layout is reformatted, with neutral prompts for some illustrations. Answer positions were compared. Where an English translation reverses a safety instruction or answer, a corrected translation may appear. Check the source notes after answering. Check current official guidance before the exam.")}</p>
        ${ext(pack.edition.catalog[bank], t("交通部公路局題庫", "Highway Bureau question bank"))}
        ${ext("https://www.thb.gov.tw/cp.aspx?n=439", t("政府網站資料開放宣告", "Government reuse notice"))}
      </section>
      <section class="stack"><h2>${t("官方原始檔", "Original documents")}</h2>
        ${refs.map((ref) => `<div>${ext(ref.url, ref.id + " · " + (ref.language === "zh" ? "繁中" : "English"))} <small>${ref.date} · ${count(ref.count)}</small></div>`).join("")}
        ${link("clips", t("影片題索引", "Video index"))}
      </section>
    </div></article>`;
}
function installGuide() {
  const start = link("home", t("雞駕久首頁", "GEDUI home page"));
  const exams = link("test", t("模擬考", "Mock exam"));
  return `<article class="panel install-guide">
    ${heading(installTitle(), statusBadge())}
    <div class="split">
      <section class="tint stack">
        <h2>iPhone / iPad · Safari</h2>
        <ol>
          <li>${t(`用 Safari 開啟${start}。`, `Open the ${start} in Safari.`)}</li>
          <li>${t("點「<strong>分享</strong>」（方框加向上箭頭）。若沒看到，請先開啟「頁面選單」。", "Tap <strong>Share</strong> (a square with an up arrow). If it’s hidden, open the page menu.")}</li>
          <li>${t("選擇「<strong>加入主畫面</strong>」。若沒看到，iPad 請點「檢視更多內容」，iPhone 請滑到底部點「編輯動作」。", "Choose <strong>Add to Home Screen</strong>. If it’s missing, tap View More on iPad or scroll down to Edit Actions on iPhone.")}</li>
          <li>${t("若有「<strong>打開為網頁 App</strong>」選項，請開啟，然後點「<strong>加入</strong>」。", "Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.")}</li>
        </ol>
      </section>
      <section class="stack">
        <h2>Android · Chrome</h2>
        <ol>
          <li>${t(`用 Chrome 開啟${start}。`, `Open the ${start} in Chrome.`)}</li>
          <li>${t("點網址列旁的「<strong>更多</strong>」（⋮）。", "Tap <strong>More</strong> (⋮) beside the address bar.")}</li>
          <li>${t("選擇「<strong>加到主畫面</strong>」或「<strong>安裝並建立捷徑</strong>」。", "Choose <strong>Add to Home screen</strong> or <strong>Install and create shortcut</strong>.")}</li>
          <li>${t("點「<strong>安裝</strong>」並依提示確認。若只有「<strong>建立捷徑</strong>」，點選後再點「<strong>新增</strong>」。", "Tap <strong>Install</strong> and confirm. If you only see <strong>Create shortcut</strong>, choose it and tap <strong>Add</strong>.")}</li>
        </ol>
      </section>
    </div>
    <section class="pad">
      <h2>${t("第一次從主畫面開啟", "First time opening from the home screen")}</h2>
      <p>${t(
        `保持連線，點主畫面上的「雞駕久」（GEDUI）圖示。顯示「<strong>可離線使用</strong>」後，就能離線練習汽、機車題庫。要離線模擬考，請到「${exams}」分別下載所需車種的影片。`,
        `While online, tap the new GEDUI (雞駕久) icon. Wait for <strong>Ready offline</strong> before using either question bank without a connection. For timed exams, download videos for each licence you need under ${exams}.`,
      )}</p>
    </section>
  </article>`;
}
function settings() {
  return `<article class="panel">${heading(t("設定與備份", "Settings & backup"), statusBadge())}<div class="split">
    <section class="tint stack"><h2>${t("練習設定", "Study settings")}</h2>
    <label>${t("預設題目語言", "Default question language")}${select("questionLang", { auto: t("跟隨介面", "Use interface language"), zh: "繁體中文", en: "English" }, state.question)}</label>
    <label>${t("顯示模式", "Appearance")}${select("theme", { auto: t("跟隨系統", "System"), light: t("淺色", "Light"), dark: t("深色", "Dark") }, state.theme)}</label>
    <label class="inline"><input type="checkbox" id="tips" ${state.tips ? "checked" : ""}>${t("顯示記憶提示", "Show memory aids")}</label>
    ${link("install", icon("download") + installTitle() + icon("next"), "btn")}
    ${button("archive", t("封存此駕照並切換", "Archive this licence and switch"))}
    </section>
    <section class="stack"><h2>${t("本機進度", "Local progress")}</h2>
      <p>${t("不需帳號。備份含兩種駕照的作答、模擬考結果、收藏與私人筆記，不含進行中的練習。清除瀏覽器資料或換機前請先另存。", "No account. Export answers, exam receipts, bookmarks and private notes for both licences. Active sets stay here. Save the file somewhere safe before clearing browser data or changing devices.")}</p>
      <small>${t("上次匯出", "Last export")} · ${state.exported ? fmtDate(state.exported) : "—"}</small>
      ${button("export", icon("download") + t("匯出備份", "Export backup"), "primary")}
      <input id="file" type="file" accept=".json,application/json" hidden>
      ${button("import", t("匯入備份", "Import backup"))}
      ${button("erase", t("清除所有進度", "Erase all progress"), "text error")}
    </section></div></article>`;
}
function render(focus = false) {
  if (location.hash === "#demo" && !demo) window.history.replaceState(null, "", "#test");
  // A reload can land between committing the paper and showing its receipt.
  if (location.hash === "#exam" && !state.exam)
    window.history.replaceState(null, "", state.exams.length ? "#receipt-" + state.exams[0].uid : "#test");
  const page = location.hash.slice(1);
  header(
    page.startsWith("receipt-")
      ? "test"
      : { read: "bank", study: "home", "last-look": "review", compare: "bank", demo: "test", clips: "test" }[
          page
        ] ||
          page ||
          "home",
  );
  const routes = {
    home,
    bank,
    review,
    read: study,
    "last-look": study,
    study,
    compare,
    test: mock,
    install: installGuide,
    settings,
    sources,
    clips,
    demo: walkthrough,
  };
  if (!timed.renderPage(page)) {
    $("#content").innerHTML = Object.hasOwn(routes, page) ? routes[page]() : home();
    if (page === "bank") results();
    if (page === "test") timed.refresh();
  }
  if (focus) {
    window.scrollTo(0, 0);
    $("#content").focus({ preventScroll: true });
  }
}

function changeLicence(key) {
  if (key !== licence()) {
    state.licence = key;
    delete state.archived[key];
    catalog = emptyCatalog();
    demo = null;
  }
  persist();
  go("home");
}
function ask(label, action, detail) {
  dialog(
    label,
    `<div class="stack"><p>${detail}</p>${button(action, label, "primary")}${button("close", t("取消", "Cancel"))}</div>`,
  );
}
function handle(action, v, el) {
  if (action.startsWith("exam-")) return timed.act(action, v);
  if (state.exam && action !== "close") return;
  const s = current(),
    id = s?.ids[s.index];
  switch (action) {
    case "language":
      state.lang = t("en", "zh");
      break;
    case "licence":
      return dialog(
        t("選擇駕照", "Choose your licence"),
        `<div class="stack">${["car", "moto"].map((k) => button("switch", icon(k) + (k === "car" ? t("普通小型車", "Passenger car") : t("普通重型機車", "Motorcycle")) + (k === licence() ? icon("check") : "") + (state.archived[k] ? t("（重啟）", " · Restore") : ""), k === licence() ? "primary" : "", k)).join("")}</div>`,
      );
    case "switch":
      return changeLicence(v);
    case "archive":
      return ask(
        t("封存此駕照", "Archive this licence"),
        "archived",
        t("保留紀錄，從車種選單可以再次開啟。", "History is preserved. Reopen it from the licence menu."),
      );
    case "archived":
      state.archived[licence()] = true;
      return changeLicence(car() ? "moto" : "car");
    case "close":
      return close();
    case "status":
      return dialog(
        status(),
        `<div class="stack"><p>${
          offline === "stale"
            ? t("關閉所有分頁後重新開啟即可使用新版。", "Close all tabs and reopen to use the update.")
            : t(
                "首次連線時會下載兩種駕照的題庫、附圖與詳解，約 18 MB。完成後可離線使用。影片請至模擬考另行下載。官方網站及原始 PDF 需連線。",
                "Both banks, illustrations and explanations download on first use, about 18 MB. Download the video pack under Mock exam. Official sites and PDFs need a connection.",
              )
        }</p>
        ${offline === "error" ? button("retry", t("重試下載", "Retry download")) : ""}
        ${link("install", installTitle())}
        ${link("sources", t("題庫與來源", "Sources & edition"))}${link("settings", t("設定與備份", "Settings & backup"))}</div>`,
      );
    case "retry":
      close();
      updateStatus("loading");
      return install();
    case "quick":
      return startSet({ filter: v });
    case "setup":
      return configure(v);
    case "last":
      return configure("last");
    case "replace":
      return activate(setup.waiting);
    case "filtered":
      return configure(catalog.filter, catalog.topic, catalog.search);
    case "chapter":
      catalog = { search: "", topic: v, filter: "all", page: 0 };
      return go("bank");
    case "review-group":
      catalog = { search: "", topic: "all", filter: v, page: 0 };
      return go("bank");
    case "reset":
      catalog = emptyCatalog();
      return render(true);
    case "page":
      catalog.page += Number(v);
      results();
      $("#results").scrollIntoView();
      return;
    case "read":
      return startSet({ ids: filtered().slice(filtered().indexOf(v)), mode: "browse" });
    case "single":
      return startSet({ ids: [v], mode: "browse" });
    case "pair":
      return startSet({ ids: pairs()[Number(v)].ids });
    case "repeat":
      return startSet({ ids: s.ids.slice(), lang: s.lang, mode: s.mode });
    case "errors":
      return startSet({ ids: s.choices.filter((c) => !c.correct).map((c) => c.id), lang: s.lang });
    case "save":
      event(v, "save", { value: !rec(v).saved });
      el.setAttribute("aria-pressed", String(rec(v).saved));
      persist();
      return;
    case "choice":
      if (s.open || s.mode !== "practice") return;
      s.selected = Number(v);
      document.querySelectorAll(".options .choice").forEach((b) => {
        b.classList.toggle("chosen", b === el);
        b.setAttribute("aria-pressed", String(b === el));
      });
      $('[data-act="confirm"]').disabled = false;
      persist();
      return;
    case "confirm": {
      if (s.open || !s.selected || s.mode !== "practice") return;
      const first = !rec(id).answered;
      event(id, "grade", { choice: s.selected, unsure: !!s.unsure, assisted: false, language: s.lang });
      s.choices.push({
        id,
        choice: s.selected,
        key: items[id].key,
        correct: s.selected === items[id].key,
        first,
      });
      s.open = true;
      break;
    }
    case "reveal":
      reveal(s);
      break;
    case "both":
      s.both = !s.both;
      break;
    case "unsure":
      if (!s.open && s.mode === "practice") s.unsure = !s.unsure;
      else {
        event(id, "unsure", { value: !rec(id).unsure });
        s.unsure = rec(id).unsure;
      }
      break;
    case "note":
      return dialog(
        t("私人筆記", "Private note"),
        `<form id="note" class="stack">
        <textarea id="text" rows="5" maxlength="2000" aria-label="${id}">${esc(rec(v).note)}</textarea>
        <button class="primary">${t("儲存筆記", "Save note")}</button></form>`,
      );
    case "report": {
      const q = items[v];
      const lang = el.dataset.lang;
      const row = explanationFor(q);
      const card = el.closest(".rationale");
      const both = card ? card.querySelector(".translation[open]") : s?.both;
      const version = row
        ? `\n${t("詳解", "Explanation")} v${row.version} · ${both ? "zh + en" : lang} · ${row.checked}`
        : "";
      return dialog(
        t("勘誤資料", "Correction details"),
        `<div class="stack"><p>${t("複製以下資料附上您的說明。未自動傳送任何資料。", "Copy these details with your comments. Nothing has been sent.")}</p>
        <textarea readonly rows="4">${q.id} · ${q.rev}
${lang} · ${pack.edition.checked}
ZH p. ${q.zh.page} · EN p. ${q.en.page}${esc(version)}</textarea>${source(q, lang)}</div>`,
      );
    }
    case "zoom":
      return dialog(
        esc(el.dataset.question),
        `<img class="zoom" src="./data/${esc(v)}" alt="${t("題目附圖", "Question diagram")}">`,
      );
    case "prev":
      return next(s, -1);
    case "next":
      return next(s);
    case "demo":
      demo = { i: 0, flags: [], choices: [] };
      return go("demo");
    case "jump":
      demo.i = Number(v);
      break;
    case "flag":
      demo.flags[demo.i] = !demo.flags[demo.i];
      break;
    case "demo-choice":
      demo.choices[demo.i] = Number(v);
      break;
    case "hand-in":
      return ask(
        t("確認交卷", "Submit walkthrough"),
        "submit-demo",
        t("未作答", "Unanswered") + " · " + (3 - demo.choices.filter(Boolean).length),
      );
    case "submit-demo":
      demo.done = true;
      close();
      break;
    case "export":
      storage.exportFile(state.events, timed.exportResults());
      state.exported = Date.now();
      break;
    case "import":
      return $("#file").click();
    case "merge": {
      const merged = new Map([...pending, ...state.events].map((e) => [e.id, e]));
      try {
        replay([...merged.values()]);
      } catch {
        return invalidBackup();
      }
      pending = [];
      state.exams = [...new Map([...pendingExams, ...state.exams].map((r) => [r.uid, r])).values()]
        .sort((a, b) => b.ended - a.ended)
        .slice(0, 30);
      pendingExams = [];
      Object.assign(state, reconcileSessions());
      persist();
      return go("review");
    }
    case "erase":
      return ask(
        t("清除所有進度", "Erase all progress"),
        "destroy",
        t(
          "清除這台裝置的所有作答、筆記與進度。此操作無法復原。",
          "Delete answers, notes and progress on this device. This cannot be undone.",
        ),
      );
    case "destroy":
      state = defaults();
      catalog = emptyCatalog();
      demo = setup = null;
      pending = [];
      pendingExams = [];
      replay();
      persist();
      return go("home");
    default:
      return;
  }
  persist();
  render();
  if (action === "unsure" || action === "both") {
    document.querySelector(`[data-act="${action}"]`)?.focus();
  }
  if (["confirm", "reveal"].includes(action)) {
    const feedback = $("#feedback");
    feedback.setAttribute("tabindex", "-1");
    feedback.focus({ preventScroll: true });
    // Keep the answer controls close to the verdict on short screens.
    feedback.querySelector('[role="status"]').scrollIntoView({ block: "nearest" });
  }
}
async function importProgress(file) {
  try {
    if (file.size > 32 * 1024 * 1024) throw Error("length");
    const raw = await file.text();
    pending = storage.readBackup(raw);
    pendingExams = timed.importResults(JSON.parse(raw).exams);
    const examCount = pendingExams.filter((r) => !state.exams.some((local) => local.uid === r.uid)).length;
    const known = new Set(state.events.map((e) => e.id));
    const n = new Set(pending.filter((e) => !known.has(e.id)).map((e) => e.id)).size;
    const obsolete = pending.filter((e) => items[e.item]?.rev !== e.rev).length;
    ask(
      t("合併備份", "Merge backup"),
      "merge",
      t(
        `將新增 ${n} 筆紀錄。${obsolete} 筆舊版紀錄僅封存。`,
        `Add ${n} new records. ${obsolete} older records will be kept as history only.`,
      ) + t(` 模擬考新增 ${examCount} 筆。`, ` New exam receipts: ${examCount}.`),
    );
  } catch {
    invalidBackup();
  }
}
function invalidBackup() {
  pending = [];
  pendingExams = [];
  dialog(
    t("無法匯入", "Unable to import"),
    t("請選擇有效的「雞駕久」備份檔。", "Choose a valid GEDUI backup file."),
  );
}
// A fold changes the width while the keyboard typically changes only the
// height. Reflow in CSS without recreating a playing video or focused answer.
function watchLayout() {
  const nav = $("#navigation");
  let width = innerWidth,
    focused,
    frame;
  const updateBar = () => {
    const height = getComputedStyle(nav).position === "fixed" ? nav.offsetHeight : 0;
    document.documentElement.style.setProperty("--nav-height", height + "px");
    return height;
  };
  const remember = () => {
    if (frame || width !== innerWidth) return;
    const el = document.activeElement;
    focused = null;
    if (!el?.matches(".work button, .work video, .exam-grid button, #filters :is(select,input)")) return;
    const box = el.getBoundingClientRect();
    if (box.bottom > 0 && box.top < innerHeight) focused = el;
  };
  new ResizeObserver(updateBar).observe(nav);
  document.addEventListener("focusin", remember);
  window.addEventListener("scroll", remember, { passive: true });
  window.addEventListener("resize", () => {
    if (width === innerWidth) return;
    width = innerWidth;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      const bottom = innerHeight - updateBar();
      if (!focused || focused !== document.activeElement) return;
      const box = focused.getBoundingClientRect();
      const top = $(".live-paper .heading")?.offsetHeight || 0;
      if (box.bottom > bottom || box.top < top) focused.scrollIntoView({ block: "nearest" });
    });
  });
}
function listen() {
  watchLayout();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
  window.addEventListener("hashchange", () => {
    close();
    render(true);
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (b && !b.disabled) handle(b.dataset.act, b.dataset.value, b);
    if (e.target.closest('dialog a[href^="#"]')) close();
    if (e.target.closest("#skip")) {
      e.preventDefault();
      $("#content").focus();
    }
  });
  document.addEventListener("submit", (e) => {
    e.preventDefault();
    if (e.target.id === "setup") startSet({ ...setup, lang: $("#set-lang").value });
    if (e.target.id === "note") {
      const s = current();
      event(s.ids[s.index], "note", { text: $("#text").value.trim() });
      close();
      persist();
      render();
    }
  });
  const search = () => {
    catalog.search = $("#query").value;
    catalog.page = 0;
    results();
  };
  document.addEventListener("input", (e) => {
    if (e.target.id === "query" && !e.isComposing) search();
    if (e.target.id === "custom") sizeSetup();
  });
  document.addEventListener("compositionend", (e) => {
    if (e.target.id === "query") search();
  });
  document.addEventListener("change", (e) => {
    const { id, value, checked } = e.target;
    // These text inputs already refresh on input. Replacing the launch
    // button's text on blur can swallow the first click in WebKit.
    if (id === "query" || id === "custom" || id === "exam-lang" || state.exam) return;
    if (e.target.closest("#setup")) return sizeSetup();
    if (["topic", "filter"].includes(id)) {
      catalog[id] = value;
      catalog.page = 0;
      return results();
    }
    if (id === "file" && e.target.files.length) return importProgress(e.target.files[0]);
    if (id === "questionLang") state.question = value;
    if (id === "exam-date") {
      state.dates[licence()] = value;
      return persist();
    }
    if (id === "tips") {
      state.tips = checked;
      document.querySelectorAll(".pair .tip").forEach((tip) => (tip.hidden = !checked));
      return persist();
    }
    if (id === "theme") state.theme = value;
    if (id === "auto") {
      state.autoReveal = checked;
      if (checked) reveal(current());
    }
    persist();
    render();
  });
  document.addEventListener(
    "toggle",
    (e) => {
      if (!e.target.isConnected || !e.target.open) return;
      if (e.target.matches("details.pair")) openPair(e.target);
      if (e.target.matches("details.related")) revealRelated(e.target);
    },
    true,
  );
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) render();
  });
}
async function boot() {
  const file = fetch("./data/bank.json").then((r) => r.json());
  await init();
  pack = await file;
  pack.media = await fetch("./data/media.json").then((r) => r.json());
  const questions = pack.questions.map(studyQuestion);
  items = Object.fromEntries(questions.map((q) => [q.id, q]));
  videos = pack.videos;
  engine = new Study(JSON.stringify(questions));
  try {
    state = { ...state, ...(await storage.open()) };
  } catch {
    storageError = "storage";
  }
  replay();
  let changed = false;
  for (const group of [state.sessions, state.lastLook, state.reading || {}])
    for (const [key, s] of Object.entries(group)) {
      if (s.ids.some((id, i) => items[id]?.rev !== s.revs[i])) {
        delete group[key];
        changed = true;
      }
    }
  const reconciled = reconcileSessions();
  const completed = reconciled.history !== state.history;
  Object.assign(state, reconciled);
  timed = createExam({
    t,
    rationale,
    explanationFor,
    esc,
    button,
    link,
    ext,
    heading,
    dialog,
    close,
    go,
    render,
    fmtDate,
    licence,
    questionLang,
    today,
    expose(q) {
      if (items[q.id]?.rev === q.rev && !rec(q.id).answered && !rec(q.id).exposed) {
        event(q.id, "glance");
        persist();
      }
    },
    state: () => state,
    pack: { ...pack, questions },
    replay,
    reconcileSessions,
    storageError: () => storageError,
    notify: (err) => {
      storageError = err.message;
      showStorage();
    },
  });
  $("#loading").remove();
  listen();
  // Rendering can immediately submit an expired paper. Queue any cursor
  // cleanup first so it cannot restore the attempt after the receipt commits.
  if (changed || completed) persist();
  render();
  install();
  if (changed) {
    dialog(
      t("題庫已更新", "Bank updated"),
      t(
        "部分練習含有變更的題目，已結束該組。保留未變更的進度。",
        "An open set contained changed questions and has closed. Unchanged progress is preserved.",
      ),
    );
  }
}
boot().catch((err) => {
  console.error(err);
  const msg = $("#loading") || $("#content");
  msg.textContent = "載入失敗，請重新連線並重試。 Unable to load. Reconnect and reload.";
});
