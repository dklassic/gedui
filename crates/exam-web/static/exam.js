import { ExamBank } from "./pkg/exam_web.js";
import { download, inventory, loadClip, prepare, release, remove, sizeText } from "./media.js";
import * as storage from "./storage.js";
import { icon } from "./icons.js";

const $ = (s) => document.querySelector(s);
const seconds = (ms) => Math.ceil(Math.max(ms, 0) / 1000);
const formatClock = (s) => [Math.floor(s / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
const answered = (a) => a.answers.filter(Boolean).length;
const paperId = () => crypto.randomUUID();

// Select just one representative per distinct video file. Different official
// clip numbers may contain identical footage. Keep every row in the index.
export function uniqueClips(rows, seed) {
  const byFile = new Map();
  for (const row of rows) {
    const id = row.media?.sha256 || row.clip;
    if (!byFile.has(id)) byFile.set(id, []);
    byFile.get(id).push(row);
  }
  return [...byFile.values()].map((group, i) => group[((seed + i) >>> 0) % group.length]);
}

export function createExam(ctx) {
  const {
    t,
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
    state,
    pack,
    notify,
  } = ctx;
  const videos = pack.videos.map((v) => ({ ...v, media: pack.media[v.clip] }));
  const indexed = Object.fromEntries([...pack.questions, ...videos].map((q) => [q.id, q]));
  const scoreEngine = new ExamBank("[]");
  let activeUrls = new Map(),
    reviewURL,
    operation,
    detail = 0,
    reviewId,
    finishing = false,
    problem = "",
    restoring = false;
  let unloading = false,
    failureTimer;
  let baseline = Date.now(),
    tickBase = performance.now();
  const now = () =>
    Math.max(Date.now(), baseline + Math.floor(performance.now() - tickBase), state().exam?.savedAt || 0);
  const remaining = (a) => Math.max(a.deadline - now(), 0);
  const list = () => videos.filter((v) => v.licence === licence());
  const files = () =>
    uniqueClips(list(), 0)
      .map((v) => v.media)
      .filter(Boolean);
  const langLabel = (lang) => (lang === "zh" ? "繁體中文" : "English");
  const name = (kind) => (kind === "car" ? t("普通小型車", "Car") : t("普通重型機車", "Motorcycle"));
  const results = () => state().exams.filter((r) => r.licence === licence());
  const score = (keys, answers) =>
    JSON.parse(scoreEngine.score(Uint8Array.from(keys), Uint8Array.from(answers)));
  function message(e) {
    if (e?.name === "QuotaExceededError" || e?.kind === "quota")
      return t("裝置空間不足。請釋出空間後再試。", "Free some device space and try again.");
    switch (e?.kind) {
      case "decode":
        return t(
          "裝置無法解碼影片。請使用支援 MP4 的瀏覽器。",
          "Could not decode a clip. Use an MP4-compatible browser.",
        );
      case "image":
        return t(
          "無法讀取題目圖片。請重新連線再試。",
          "An illustration could not load. Reconnect and retry.",
        );
      case "corrupt":
        return t(
          "影片驗證失敗。請重新下載缺少的影片。",
          "A clip failed verification. Download the missing clip again.",
        );
      case "rules":
        return t(
          "所選日期不適用目前的考試規則。請確認日期或使用官方模擬考。",
          "The selected date is outside this rule profile. Check the date or use official practice.",
        );
      case "storage":
        return t("模擬考需要可用的本機儲存空間。", "Timed exams require working local storage.");
      case "missing":
        return t("缺少影片，請完成離線下載。", "Download the missing videos before starting.");
    }
    return t(
      "無法完成準備。請確認網路及可用空間後再試。",
      "Preparation failed. Check your connection and available space, then retry.",
    );
  }

  function setup() {
    const car = licence() === "car";
    return `<section class="panel stack exam-setup">
      <div class="row between"><h2>${t("計時模擬考", "Timed mock exam")}</h2><span class="pill">${car ? "2026-06-30" : "2026-01-30"} ${t("起", "rules")}</span></div>
      <div class="exam-facts">
        <div><strong>50</strong>${t("題", "questions")}</div><div><strong>30</strong>${t("分鐘", "minutes")}</div><div><strong>85</strong>${t("分及格", "pass mark")}</div>
      </div>
      <p>${car ? t("5 題影片、45 題選擇題，含速度管理。", "5 videos and 45 other questions, including collision speed.") : t("10 題影片、5 題情境圖及 35 題一般選擇題。", "10 videos, 5 illustrated scenarios and 35 other questions.")} ${t("每題 2 分，答對 43 題及格。", "2 points each. 43 correct to pass.")}</p>
      <div class="exam-fields">
        <label>${t("考試語言", "Exam language")}<select id="exam-lang"><option value="zh">繁體中文</option><option value="en" ${questionLang() === "en" ? "selected" : ""}>English</option></select></label>
        <label>${t("預計考試日（可留白）", "Exam date (optional)")}<input id="exam-date" type="date" value="${esc(state().dates[licence()])}"></label>
      </div>
      <div id="exam-media" class="stack" aria-live="polite"></div>
      ${button("exam-start", icon("test") + t("開始模擬考", "Start timed exam"), "primary", "", "disabled")}
      <small>${t("影片與附圖確認可播放後才開始計時。", "The timer starts after media checks pass.")}</small>
      <details><summary>${t("抽題與作答方式", "How this mock works")}</summary>
        <p>${t("影片自動靜音播放，選項同時顯示，可直接作答。可暫停影片或重設至開頭。交卷前可跳題或修改答案。暫停影片或離開畫面仍計時，未作答不給分。", "Videos start muted with all choices visible. Answer anytime, pause the clip or reset it to the first frame. You can skip questions and revise answers before submitting. The clock keeps running if you pause or leave. Blanks score zero.")}</p>
        <p>${car ? t("保留碰撞速度、行人優先及路口停讓題。公路局未公布完整加權，其他題目隨機抽選。", "Includes collision speed, pedestrian priority and junction yielding. Remaining draws are random because the full official weights are unpublished.") : t("依公布比例分配 12 題觀念、12 題停讓、11 題安全駕駛。此為依比例推算。", "The 12 rules, 12 yielding and 11 safe-driving items follow the published percentages. Exact draw weights may differ.")}</p>
        <p>${t("本機題庫排除待核對題目及同檔影片重複出題。實際試卷可能不同。", "This bank excludes disputed translations and avoids repeated footage. Actual exam papers may differ.")}</p>
        ${ext("https://www.thb.gov.tw/News_Content_table.aspx?n=12181&s=" + (car ? "300189&sms=14672" : "288181"), t("公路局考試新制", "Highway Bureau rules"))}
      </details>
      </section>`;
  }
  function history() {
    const rows = results();
    if (!rows.length) return "";
    const recent = rows.filter((r) => r.score).slice(0, 5);
    return `<section class="panel pad stack"><h2>${t("模擬考紀錄", "Mock history")}</h2>
     ${recent.length ? `<small>${t("最近成績（由新到舊）", "Recent scores, newest first")} · ${recent.map((r) => r.score.points).join(" · ")}</small>` : ""}
     ${rows.map((r) => button("exam-review", `<span>${fmtDate(r.ended)} · ${langLabel(r.lang)}</span><strong>${r.score ? r.score.points + " / 100" : t("已中斷", "Interrupted")}</strong>${icon("next")}`, "chapter", r.uid)).join("")}</section>`;
  }
  async function refresh() {
    const box = $("#exam-media");
    if (!box) return;
    const group = files(),
      expected = group.length;
    const main = $("#content [data-act=exam-start]");
    main.disabled = true;
    $("#exam-lang").disabled = $("#exam-date").disabled = operation?.type === "start";
    if (operation) {
      showOperation();
      return;
    }
    if (!expected || list().some((v) => !v.media)) {
      box.innerHTML = `<p class="error">${t("此版本的影片檔不完整，無法開始完整測驗。請使用官方模擬考。", "This build lacks the complete video pack. Use the government simulator.")}</p>`;
      return;
    }
    try {
      const { count, needed } = await inventory(group);
      if (!box.isConnected || operation) return;
      const done = count === expected;
      const installed = !!navigator.serviceWorker?.controller;
      box.innerHTML = `<div class="row between"><strong>${icon(done ? "offline" : "download")} ${t("離線影片", "Offline videos")} · ${count} / ${expected}</strong>
       ${done ? `<small>${sizeText(group.reduce((n, f) => n + f.bytes, 0))}</small>` : ""}</div>
       <small>${t("涵蓋 " + list().length + " 道公路局影片題，同一影片僅下載一次。", "Covers " + list().length + " official video questions. Shared clips download once.")}</small>
       ${done ? "" : button("exam-download", icon("download") + t("下載離線影片", "Download videos") + " · " + sizeText(needed), "primary")}
       ${count ? button("exam-remove", t("移除此車種的影片", "Remove this video pack"), "text") : ""}
       ${!installed ? `<small>${t("開始前請先完成離線題庫下載。", "Wait for the offline question bank to finish installing before starting.")}</small>` : ""}
       ${problem ? `<p role="alert" class="error">${problem}</p>` : ""}`;
      main.disabled = !done || !installed || !!ctx.storageError();
    } catch {
      box.textContent = message({ kind: "storage" });
    }
  }
  function showOperation() {
    const box = $("#exam-media");
    if (!box || !operation) return;
    const { done, total, type } = operation;
    const action =
      type === "fetch"
        ? t("下載影片", "Downloading videos")
        : t("檢查考題與影片", "Checking questions and video");
    if (!box.querySelector("progress")) {
      box.innerHTML = `<strong></strong><progress aria-label="${action}"></progress>${button("exam-cancel", t("取消", "Cancel"), "text")}`;
    }
    box.querySelector("strong").textContent = `${action} · ${done} / ${total}`;
    const progress = box.querySelector("progress");
    progress.max = Math.max(total, 1);
    progress.value = done;
    $("#exam-lang").disabled = $("#exam-date").disabled = type === "start";
    $('[data-act="exam-start"]').disabled = true;
  }
  async function run(type) {
    if (operation || state().exam) return;
    const ctl = new AbortController(),
      kind = licence(),
      lang = $("#exam-lang").value;
    const date = state().dates[kind] || today();
    const op = { ctl, type, licence: kind, done: 0, total: files().length };
    operation = op;
    problem = "";
    showOperation();
    const update = (n, total = op.total) => {
      if (op === operation) {
        op.done = n;
        op.total = total;
        showOperation();
      }
    };
    try {
      if (type === "fetch") {
        await download(files(), ctl.signal, update);
        return;
      }
      const seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
      const engine = new ExamBank(JSON.stringify([...pack.questions, ...uniqueClips(videos, seed)]));
      let draw;
      try {
        draw = JSON.parse(engine.draw(kind, date, seed));
      } catch {
        throw { kind: "rules" };
      } finally {
        engine.free();
      }
      const questions = draw.ids.map((id) => indexed[id]);
      const prepared = await prepare(questions, lang, ctl.signal, update);
      if (ctl.signal.aborted || kind !== licence() || location.hash !== "#test") {
        release(prepared);
        return;
      }
      release(activeUrls);
      activeUrls = prepared;
      close();
      const start = Date.now();
      baseline = start;
      tickBase = performance.now();
      state().exam = {
        ...draw,
        questions,
        uid: paperId(),
        lang,
        licence: kind,
        seed,
        date,
        edition: pack.edition.checked,
        started: start,
        deadline: start + draw.duration * 1000,
        savedAt: start,
        sequence: 0,
        index: 0,
        answers: questions.map(() => 0),
        flags: questions.map(() => false),
      };
      await save();
      if (!ctx.storageError()) go("exam");
    } catch (e) {
      if (!ctl.signal.aborted) problem = message(e);
      ctl.abort();
    } finally {
      if (operation === op) operation = null;
      refresh();
    }
  }

  function save() {
    const a = state().exam;
    if (!a || finishing) return;
    a.sequence++;
    a.savedAt = now();
    return storage.write(state()).catch(lock);
  }
  function lock(e) {
    notify(e);
    close();
    $("#content").innerHTML =
      `<article class="panel pad stack"><h1>${t("無法寫入考卷", "Could not save this attempt")}</h1>
     <p>${t("請重新載入最後一次儲存的作答，並只用一個分頁。計時仍在進行。", "Reload to recover the last saved choices. Use one tab. Time continues to run.")}</p>
     ${button("exam-reload", t("重新載入", "Reload"), "primary")}</article>`;
  }
  function tick() {
    const a = state().exam;
    if (!a || unloading || failureTimer || finishing || ctx.storageError()) return;
    const s = seconds(remaining(a));
    for (const clock of document.querySelectorAll("[data-clock]")) {
      if (clock.textContent !== formatClock(s)) clock.textContent = formatClock(s);
      clock.classList.toggle("error", s <= 300);
    }
    if (!s) finish("timeout");
  }
  setInterval(tick, 400);
  // On a reload, WebKit can report MEDIA_ERR_SRC_NOT_SUPPORTED for a
  // newly attached blob just before pagehide. Allow navigation to cancel
  // that error. Block answers and grading until it is resolved.
  function mediaFailure(a) {
    if (unloading || failureTimer || finishing || state().exam !== a) return;
    failureTimer = setTimeout(() => {
      failureTimer = undefined;
      if (!unloading && state().exam === a) finish("interrupted");
    }, 200);
  }
  window.addEventListener("pagehide", () => {
    unloading = true;
    clearTimeout(failureTimer);
    failureTimer = undefined;
  });
  window.addEventListener("pageshow", () => {
    unloading = false;
    tick();
  });
  document.addEventListener("visibilitychange", tick);
  function finishDialog() {
    const a = state().exam;
    dialog(
      t("確認交卷", "Submit this exam?"),
      `<div class="stack">
     <p>${t(`剩下 ${a.ids.length - answered(a)} 題尚未作答，空白不給分。${a.flags.filter(Boolean).length} 題已標記。`, `${a.ids.length - answered(a)} unanswered. Blanks score zero. ${a.flags.filter(Boolean).length} flagged.`)}</p>
     <strong data-clock>${formatClock(seconds(remaining(a)))}</strong>
     ${button("exam-confirm", t("確認交卷", "Submit exam"), "primary")}
     ${button("close", t("返回作答", "Keep working"))}</div>`,
    );
  }
  async function finish(reason) {
    const a = state().exam;
    if (!a || finishing || ctx.storageError()) return;
    finishing = true;
    close();
    $("#content").inert = true;
    const ended = Math.min(now(), a.deadline);
    const scored = reason !== "interrupted";
    if (scored && ended >= a.deadline) reason = "timeout";
    const keys = a.questions.map((q) => q.key);
    const result = { ...a, keys, ended, reason, score: scored ? score(keys, a.answers) : null };
    // Snapshot both displayed text and the original key. The current edition
    // must never re-grade a saved paper. Only committed answers enter practice.
    const events = [];
    if (scored)
      a.questions.forEach((q, i) => {
        if (q.media || !a.answers[i]) return;
        events.push({
          id: paperId(),
          type: "grade",
          item: q.id,
          rev: q.rev,
          choice: a.answers[i],
          unsure: false,
          assisted: false,
          language: a.lang,
          at: ended,
        });
      });
    const staged = {
      ...state(),
      events: [...state().events, ...events],
      ...ctx.reconcileSessions(events),
      exam: null,
      exams: [result, ...state().exams].slice(0, 30),
    };
    try {
      // Queued answer writes commit first. Grade, history and clearing the active
      // paper share a single revision-checked transaction, including on timeout.
      await storage.write(staged);
      Object.assign(state(), staged);
      ctx.replay();
      release(activeUrls);
      reviewId = result.uid;
      detail = 0;
      historyRoute();
    } catch (e) {
      lock(e);
    } finally {
      $("#content").inert = false;
      finishing = false;
    }
  }
  function historyRoute() {
    window.history.replaceState(null, "", "#receipt-" + reviewId);
    render(true);
  }
  function grid(a, graded = false) {
    return `<div class="exam-grid">${a.ids
      .map((id, i) => {
        const index = graded ? detail : a.index;
        const chosen = a.answers[i];
        const status =
          graded && a.score
            ? chosen === a.keys[i]
              ? "right"
              : chosen
                ? "incorrect"
                : "empty"
            : chosen
              ? "marked"
              : "empty";
        const mark =
          graded && a.score
            ? status === "right"
              ? "✓"
              : status === "incorrect"
                ? "×"
                : "–"
            : chosen
              ? "✓"
              : "";
        const desc =
          graded && a.score
            ? status === "right"
              ? t("答對", "Correct")
              : status === "incorrect"
                ? t("答錯", "Wrong")
                : t("未作答", "Blank")
            : chosen
              ? t("已作答", "Answered")
              : t("未作答", "Unanswered");
        const label = `${i + 1} · ${desc} ${a.flags[i] ? t("已標記", "Flagged") : ""}`;
        return button(
          graded ? "exam-detail" : "exam-jump",
          `${i + 1}<small>${a.flags[i] ? "⚑" : mark}</small>`,
          "num " + status + (a.flags[i] ? " flagged" : ""),
          i,
          `aria-label="${label}" ${i === index ? 'aria-current="step"' : ""}`,
        );
      })
      .join("")}</div>`;
  }
  function clock(a) {
    return `<span class="exam-clock" role="timer" aria-label="${t("剩餘時間", "Time remaining")}" data-clock>${formatClock(seconds(remaining(a)))}</span>`;
  }
  function videoControl(action, symbol, label) {
    return button(
      action,
      icon(symbol) + `<span>${label}</span>`,
      "quiet",
      "",
      `aria-controls="hazard" aria-label="${label}" title="${label}"`,
    );
  }
  function examView() {
    const a = state().exam;
    if (!activeUrls.size || restoring || finishing || !remaining(a))
      return `<section class="panel pad stack"><h1>${t("讀取考卷中", "Opening exam")}</h1>${clock(a)}</section>`;
    if (location.hash !== "#exam")
      return `<article class="panel">${heading(t("模擬考進行中", "Exam in progress"), clock(a))}
     <div class="pad stack"><h2>${name(a.licence)} · ${answered(a)} / ${a.ids.length}</h2>
     <p>${t("時間持續倒數。請於交卷後再使用題庫。", "The clock is running. Study tools return after submission.")}</p>
     ${button("exam-resume", t("繼續作答", "Resume exam"), "primary")}${button("exam-submit", t("交卷", "Submit"))}</div></article>`;
    const i = a.index,
      q = a.questions[i],
      v = q[a.lang],
      src = activeUrls.get(q.id);
    const flag = a.flags[i];
    return `<article class="panel live-paper">
     <div class="heading"><strong>${name(a.licence)} · ${t("模擬考", "Mock exam")}</strong>${clock(a)}
       ${button("exam-leave", t("暫離", "Leave"), "quiet")}</div>
     <div class="study-grid">
       <section class="work">
         <div class="row between live-index"><strong>${t("第 ", "Question ")}${i + 1} / ${a.ids.length}</strong>
         ${
           q.media
             ? `<div class="video-tools">
           ${videoControl("exam-play", "play", t("播放", "Play"))}
           ${videoControl("exam-reset", "reset", t("重設", "Reset"))}
         </div>`
             : ""
         }
         ${button("exam-flag", icon("flag") + (flag ? t("取消標記", "Unflag") : t("標記", "Flag")), "toggle", "", `aria-pressed="${flag}"`)}</div>
         <h2 class="prompt" lang="${a.lang}">${esc(v.q)}</h2>
         ${
           q.media
             ? `<video id="hazard" src="${src}" controls autoplay muted playsinline preload="auto" aria-label="${t("危險感知影片", "Hazard video")}"></video>`
             : src
               ? button(
                   "exam-zoom",
                   `<img src="${src}" alt="${t("題目附圖", "Illustration")}">${icon("zoom")}`,
                   "illustration " + (q.section === "scenario" ? "scene" : ""),
                 )
               : ""
         }
         <div id="exam-options" class="options">${options(a)}</div>
         <div class="row between exam-actions">
           ${button("exam-jump", icon("back") + t("上一題", "Previous"), "", i - 1, i === 0 ? "disabled" : "")}
           ${button("exam-grid", icon("list") + t("題號", "Grid"), "jump-grid")}
           ${i < a.ids.length - 1 ? button("exam-jump", t("下一題", "Next") + icon("arrow"), "primary", i + 1) : button("exam-submit", t("交卷", "Submit"), "primary")}
         </div>
       </section>
       <aside class="tint stack exam-map" tabindex="-1">
         <div class="row between"><h2>${t("作答進度", "Answer sheet")}</h2><b>${answered(a)} / ${a.ids.length}</b></div>
         ${grid(a)}
         <small>✓ ${t("已作答", "Answered")} · ⚑ ${t("已標記", "Flagged")} ${a.flags.filter(Boolean).length} · ${t("未作答", "Blank")} ${a.ids.length - answered(a)}</small>
         ${button("exam-submit", t("交卷", "Submit exam"), "primary")}
       </aside>
     </div></article>`;
  }
  function options(a) {
    return a.questions[a.index][a.lang].choices
      .map((c, i) => {
        const selected = a.answers[a.index] === i + 1;
        return button(
          "exam-answer",
          `<b>${i + 1}</b><span lang="${a.lang}">${esc(c)}</span>`,
          "choice " + (selected ? "chosen" : ""),
          i + 1,
          `aria-pressed="${selected}"`,
        );
      })
      .join("");
  }
  async function recover() {
    const a = state().exam;
    if (!a || unloading || failureTimer || restoring || finishing) return;
    if (!remaining(a)) return finish("timeout");
    restoring = true;
    try {
      const prepared = await prepare(a.questions, a.lang, new AbortController().signal, () => {}, true);
      if (state().exam !== a || finishing) {
        release(prepared);
        return;
      }
      activeUrls = prepared;
    } catch {
      mediaFailure(a);
    } finally {
      restoring = false;
      if (state().exam === a && !unloading && !failureTimer && !finishing && !ctx.storageError()) render();
    }
  }
  function syncPlayback(player) {
    if (!player.isConnected) return;
    const toggle = $('[data-act="exam-play"]');
    const stopped = player.paused || player.ended;
    const label = stopped ? t("播放", "Play") : t("暫停", "Pause");
    toggle.title = label;
    toggle.setAttribute("aria-label", label);
    toggle.innerHTML = icon(stopped ? "play" : "pause") + `<span>${label}</span>`;
  }
  function playVideo(player) {
    // Autoplay may be blocked or cancelled by a quick pause or navigation.
    // Keep Play available. The media error handler covers decode failures.
    player.play().catch(() => syncPlayback(player));
  }
  function attachActive() {
    const a = state().exam;
    if (!a) return;
    if (!activeUrls.size) {
      recover();
      return;
    }
    const player = $("#hazard");
    if (player) {
      player.muted = true;
      player.onplay = player.onpause = player.onended = () => syncPlayback(player);
      player.onvolumechange = () => {
        if (!player.muted) player.muted = true;
      };
      player.onerror = () => {
        if (player.isConnected) mediaFailure(a);
      };
      playVideo(player);
    }
    const img = $(".live-paper .illustration img");
    if (img)
      img.onerror = () => {
        if (img.isConnected) mediaFailure(a);
      };
    tick();
  }
  function jump(a, index) {
    if (index < 0 || index >= a.ids.length) return;
    a.index = index;
    save();
    render(true);
  }
  function activeAction(action, v) {
    const a = state().exam;
    if (!a || unloading || failureTimer || finishing || restoring || ctx.storageError()) return;
    if (!remaining(a)) return finish("timeout");
    switch (action) {
      case "exam-play":
      case "exam-reset": {
        const player = $("#hazard");
        if (!player) return;
        player.autoplay = false;
        if (action === "exam-play" && player.paused) return playVideo(player);
        player.pause();
        if (action === "exam-reset") player.currentTime = 0;
        return;
      }
      case "exam-answer":
        if (![1, 2, 3].includes(+v) || !$("#exam-options [data-act=exam-answer]")) return;
        a.answers[a.index] = +v;
        jump(a, Math.min(a.index + 1, a.ids.length - 1));
        return;
      case "exam-flag": {
        a.flags[a.index] = !a.flags[a.index];
        const flag = $('[data-act="exam-flag"]');
        flag.innerHTML = icon("flag") + (a.flags[a.index] ? t("取消標記", "Unflag") : t("標記", "Flag"));
        flag.setAttribute("aria-pressed", String(a.flags[a.index]));
        // Update only the navigator so flagging never resets video playback.
        $(".exam-map .exam-grid").outerHTML = grid(a);
        $(".exam-map > small").textContent =
          `✓ ${t("已作答", "Answered")} · ⚑ ${t("已標記", "Flagged")} ${a.flags.filter(Boolean).length} · ${t("未作答", "Blank")} ${a.ids.length - answered(a)}`;
        save();
        return;
      }
      case "exam-jump":
        return jump(a, +v);
      case "exam-submit":
        return finishDialog();
      case "exam-confirm":
        return finish("submitted");
      case "exam-resume":
        return go("exam");
      case "exam-grid":
        $(".exam-map").focus();
        $(".exam-map").scrollIntoView();
        return;
      case "exam-zoom":
        return dialog(
          t("題目附圖", "Question illustration"),
          `<img class="zoom" alt="" src="${activeUrls.get(a.ids[a.index])}">`,
        );
      case "exam-leave":
        return dialog(
          t("暫離模擬考？", "Leave the exam?"),
          `<div class="stack">${clock(a)}
         <p>${t("作答會保留，時間繼續倒數，到時自動交卷。", "Your answers are saved. Time continues and the exam submits at the deadline.")}</p>
         ${button("close", t("繼續作答", "Continue"), "primary")}${button("exam-away", t("儲存並離開", "Save and leave"))}</div>`,
        );
      case "exam-away":
        save();
        return go("test");
    }
  }

  function selectedResult() {
    return state().exams.find((r) => r.uid === location.hash.slice("#receipt-".length));
  }
  function receipt() {
    const r = selectedResult();
    if (!r) return `<div class="panel pad">${link("test", t("查看模擬考", "Mock exams"))}</div>`;
    if (reviewId !== r.uid) {
      reviewId = r.uid;
      detail = 0;
    }
    const value = r.score;
    const i = detail,
      q = r.questions?.[i],
      chosen = r.answers[i],
      key = r.keys[i];
    const matched = q && q.id === r.ids[i] && key === q.key && (!r.revs || r.revs[i] === revision(q));
    const row = matched && ctx.explanationFor(q);
    const current = indexed[r.ids[i]];
    // Older papers may have shown an English translation that reverses the
    // question. Keep the saved words and score without endorsing that wording.
    const oldTranslation = r.lang === "en" && q && current && !q.media &&
      (q.en.q !== current.en.q || q.en.choices.some((choice, j) => choice !== current.en.choices[j]));
    const tip = value
      ? value.passed
        ? t("及格", "Passed")
        : t("未及格", "Below pass mark")
      : t("中斷 · 不計分", "Interrupted · Unscored");
    return `<article class="panel">
      ${heading(t("模擬考結果", "Exam result"), link("test", t("回模擬考", "All exams")))}
      <div class="study-grid">
        <section class="work stack">
          ${
            value
              ? `<div class="row"><strong class="big">${value.points} / 100</strong> <span class="pill ${value.passed ? "success" : "rust"}">${tip}</span>${r.reason === "timeout" ? pillText(t("時間到", "Time up")) : ""}</div>
          <p>${t(`答對 ${value.correct} 題 · 答錯 ${50 - value.correct - value.blank} 題 · 未作答 ${value.blank} 題`, `${value.correct} correct · ${50 - value.correct - value.blank} wrong · ${value.blank} blank`)}</p>`
              : `<h2>${tip}</h2><p>${t("題目媒體無法播放。保留已作答內容，不影響成績。請重新下載影片或檢查裝置後再試。", "Media could not play. Your choices are preserved without a score. Check your device and the video pack before retrying.")}</p>`
          }
          <h2>${i + 1} / 50 · ${esc(r.ids[i])} ${r.flags[i] ? "⚑" : ""}</h2>
          ${oldTranslation ? `<p class="source-warning">${t("這份考卷使用舊版英文。請在題庫查看目前的題目與選項。", "This paper used earlier English wording. Check the current question and choices in Bank.")}</p>` : ""}
          ${(!value || oldTranslation) && row?.warning ? `<p class="source-warning" lang="${r.lang}">${esc(row.warning[r.lang])}</p>` : ""}
          ${
            q
              ? `<p class="prompt" lang="${r.lang}">${esc(q[r.lang].q)}</p>
           ${
             q.media
               ? `<div id="receipt-clip"></div>`
               : (q[r.lang].image || q.image) && indexed[q.id]?.rev === q.rev
                 ? `<img class="review-image" alt="${t("題目附圖", "Question diagram")}" src="./data/${esc(q[r.lang].image || q.image)}">`
                 : ""
           }
           ${q[r.lang].choices.map((c, j) => `<div class="choice btn ${oldTranslation ? "" : key === j + 1 ? "correct" : chosen === j + 1 ? "wrong" : ""}"><b>${j + 1}</b><span>${esc(c)}</span>${!oldTranslation && key === j + 1 ? "✓" : ""}${chosen === j + 1 ? t("已選", "Chosen") : ""}</div>`).join("")}`
              : t(
                  "此題版本已變更，僅顯示原始作答紀錄。",
                  "This revision has changed. Only the original receipt remains.",
                )
          }
          <p>${t("你的答案", "Your answer")} · ${chosen || t("未作答", "Blank")}　${row?.warning || oldTranslation ? t("題庫答案", "Official key") : t("正確答案", "Answer key")} · ${key}</p>
          ${value && row && !oldTranslation
            ? ctx.rationale(q, r.lang, chosen, { receipt: true })
            : ""}
          <div class="row between">${button("exam-detail", icon("back") + t("上一題", "Previous"), "", i - 1, i === 0 ? "disabled" : "")}
          ${button("exam-detail", t("下一題", "Next") + icon("arrow"), "", i + 1, i === 49 ? "disabled" : "")}</div>
        </section>
        <aside class="tint stack">
          <h2>${name(r.licence)} · ${langLabel(r.lang)}</h2>
          <small>${fmtDate(r.ended)} · ${formatClock(seconds(r.ended - r.started))}</small>
          ${grid(r, true)}
          <small>✓ ${t("答對", "Correct")} · × ${t("答錯", "Wrong")} · – ${t("未作答", "Blank")} · ⚑ ${t("已標記", "Flagged")}</small>
          <details><summary>${t("考卷版本", "Paper details")}</summary>
          <p>${esc(r.profile)} · ${t("題庫", "Bank")} ${esc(r.edition)} · ${t("抽題", "Draw")} v${r.sampler} · ${r.seed}</p></details>
          ${link("test", t("再考一次", "New exam"), "btn primary")}
        </aside>
      </div></article>`;
  }
  function pillText(label) {
    return `<span class="pill amber">${label}</span>`;
  }
  async function attachReview() {
    const container = $("#receipt-clip");
    if (!container) return;
    const q = selectedResult().questions[detail];
    try {
      const blob = await loadClip(q.media);
      if (container.isConnected) {
        reviewURL = URL.createObjectURL(blob);
        container.innerHTML = `<video controls muted playsinline src="${reviewURL}"></video>`;
      }
    } catch {
      container.innerHTML = ext(q.url, t("開啟官方影片", "Open official clip"));
    }
  }
  async function playIndex(v) {
    const q = videos.find((q) => q.id === v);
    if (!q) return;
    if (reviewURL) URL.revokeObjectURL(reviewURL);
    try {
      reviewURL = URL.createObjectURL(await loadClip(q.media));
      dialog(
        t("離線影片", "Offline clip") + " · " + q.clip,
        `<video class="clip-player" controls muted playsinline src="${reviewURL}"></video>`,
      );
    } catch {
      dialog(
        t("尚未下載", "Not available offline"),
        link("test", t("前往模擬考下載影片", "Download videos from Mock exam")),
      );
    }
  }
  function renderPage(page) {
    if (reviewURL) {
      URL.revokeObjectURL(reviewURL);
      reviewURL = null;
    }
    if (operation && (page !== "test" || state().licence !== operation.licence)) operation.ctl.abort();
    document.body.classList.toggle("taking", !!state().exam);
    if (ctx.storageError() && state().exam) {
      lock(new Error(ctx.storageError()));
      return true;
    }
    if (state().exam) {
      $("#content").innerHTML = examView();
      attachActive();
      return true;
    }
    if (page.startsWith("receipt-")) {
      $("#content").innerHTML = receipt();
      const r = selectedResult(),
        q = r?.questions[detail];
      // Interrupted papers show keys too, but none of their choices were graded.
      if (q && !q.media && (!r.score || !r.answers[detail])) ctx.expose(q);
      attachReview();
      return true;
    }
    return false;
  }
  function act(action, v) {
    if (action === "exam-reload") return location.reload();
    if (state().exam) return activeAction(action, v);
    switch (action) {
      case "exam-download":
        return run("fetch");
      case "exam-remove":
        return dialog(
          t("移除離線影片？", "Remove this video pack?"),
          `<div class="stack"><p>${t("保留作答紀錄及題庫。再次模擬考之前需要下載影片。", "Your questions and scores are kept. Download the pack again before your next mock.")}</p>
        ${button("exam-purge", t("移除影片", "Remove videos"), "primary")}${button("close", t("取消", "Cancel"))}</div>`,
        );
      case "exam-purge":
        close();
        return remove(files()).then(refresh);
      case "exam-start":
        return run("start");
      case "exam-cancel":
        operation?.ctl.abort();
        return;
      case "exam-review":
        detail = 0;
        reviewId = v;
        return go("receipt-" + v);
      case "exam-detail":
        detail = Number(v);
        render(true);
        return;
      case "exam-clip":
        return playIndex(v);
    }
  }
  function importResults(rows = []) {
    if (!Array.isArray(rows) || rows.length > 30) throw Error("Invalid exam backup");
    return rows.map((r) => {
      const array = (a) => Array.isArray(a) && a.length === 50;
      if (
        !r ||
        typeof r.uid !== "string" ||
        !/^[-0-9a-f]{36}$/.test(r.uid) ||
        !["zh", "en"].includes(r.lang) ||
        !["car", "moto"].includes(r.licence) ||
        !["submitted", "timeout", "interrupted"].includes(r.reason) ||
        ![r.ids, r.keys, r.answers, r.flags, r.revs].every(array) ||
        new Set(r.ids).size !== 50 ||
        !r.ids.every(
          (id) =>
            typeof id === "string" && (r.licence === "car" ? /^(C|VC)\d{4}$/ : /^(M|S|VM)\d{4}$/).test(id),
        ) ||
        !r.keys.every((k) => [1, 2, 3].includes(k)) ||
        !r.answers.every((k) => [0, 1, 2, 3].includes(k)) ||
        !r.flags.every((f) => typeof f === "boolean") ||
        !r.revs.every((x) => typeof x === "string" && x.length <= 88) ||
        ![r.started, r.ended, r.sampler, r.seed].every(Number.isSafeInteger) ||
        r.started < 0 ||
        r.ended < r.started ||
        r.ended - r.started > 1800000 ||
        r.ended > Date.now() + 86400000 ||
        typeof r.profile !== "string" ||
        typeof r.edition !== "string"
      )
        throw Error("Invalid exam receipt");
      const {
        uid,
        lang,
        licence,
        started,
        ended,
        reason,
        ids,
        flags,
        answers,
        keys,
        edition,
        profile,
        sampler,
        seed,
      } = r;
      const questions = ids.map((id, i) => {
        const q = indexed[id];
        return q && revision(q) === r.revs[i] && q.key === keys[i] ? q : null;
      });
      return {
        uid,
        lang,
        licence,
        started,
        ended,
        reason,
        ids,
        flags,
        answers,
        keys,
        edition,
        profile,
        sampler,
        seed,
        questions,
        revs: r.revs,
        score: reason === "interrupted" ? null : score(keys, answers),
      };
    });
  }
  function revision(q) {
    return (q?.rev || "") + (q?.media?.sha256 || "");
  }
  function exportResults() {
    return state().exams.map(
      ({
        uid,
        lang,
        licence,
        started,
        ended,
        reason,
        ids,
        flags,
        answers,
        keys,
        edition,
        profile,
        sampler,
        seed,
        questions,
        revs,
      }) => ({
        uid,
        lang,
        licence,
        started,
        ended,
        reason,
        ids,
        flags,
        answers,
        keys,
        edition,
        profile,
        sampler,
        seed,
        revs: revs || questions.map(revision),
      }),
    );
  }
  return { setup, history, refresh, renderPage, act, importResults, exportResults };
}
