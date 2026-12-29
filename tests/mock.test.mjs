import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { readFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";

const root = resolve("dist");
const media = JSON.parse(await readFile(root + "/data/media.json", "utf8"));
const enabled = Object.keys(media).length === 136;
const mock = enabled ? test : test.skip;
const mime = {
  ".wasm": "application/wasm",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".html": "text/html",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
};
let server,
  origin,
  disconnected = false;
before(async () => {
  if (!enabled) return;
  server = createServer((req, res) => {
    if (disconnected) {
      req.socket.destroy();
      return;
    }
    const file = resolve(root, "." + (req.url === "/" ? "/index.html" : req.url));
    if (!file.startsWith(root + sep)) {
      res.writeHead(404).end();
      return;
    }
    const stream = createReadStream(file);
    stream.on("error", () => res.writeHead(404).end());
    res.setHeader("Content-Type", mime[extname(file)] || "application/octet-stream");
    stream.pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  origin = "http://127.0.0.1:" + server.address().port + "/";
});
after(() => {
  server?.close();
});

async function setup(t, licence) {
  // Use a fresh disk-backed profile for each offline pack. Incognito quotas
  // can be smaller than the motorcycle library on low-memory CI machines.
  const engine = process.env.BROWSER === "webkit" ? webkit : chromium;
  const context = await engine.launchPersistentContext("", {
    viewport: { width: licence === "car" ? 1366 : 390, height: 850 },
  });
  const p = context.pages()[0] ?? (await context.newPage());
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(async () => {
    disconnected = false;
    await p.context().close();
    assert.deepEqual(errors, []);
  });
  p.setDefaultTimeout(process.env.CI ? 30000 : 15000);
  await p.clock.install({ time: new Date("2026-12-29T15:55:00Z") });
  await p.goto(origin);
  const hit = (k, value) =>
    p
      .locator('[data-act="' + k + '"]' + (value == null ? "" : '[data-value="' + value + '"]'))
      .first()
      .click();
  const go = async (page) => {
    await p.evaluate((page) => (location.hash = page), page);
    await p.waitForURL(origin + "#" + page);
  };
  await p.getByText("可離線使用", { exact: true }).first().waitFor();
  if (licence === "moto") {
    await hit("licence");
    await hit("switch", "moto");
    await p.getByText("普通重型機車筆試").waitFor();
    await hit("language");
  }
  await go("test");
  const waitForMedia = async (selector, timeout) => {
    await p.waitForSelector(selector + ", #exam-media .error", { timeout });
    const problem = p.locator("#exam-media .error");
    if (await problem.isVisible()) assert.fail("Exam preparation failed: " + (await problem.innerText()));
    await p.waitForSelector(selector);
  };
  await hit("exam-download");
  await waitForMedia("[data-act=exam-start]:enabled", 120000);
  disconnected = true;
  if (process.env.BROWSER !== "webkit") await p.context().setOffline(true);
  await p.reload();
  await p.waitForSelector("[data-act=exam-start]:enabled");
  const start = async () => {
    await hit("exam-start");
    // Let the 15-second decode probe report its own error before Playwright times out.
    await waitForMedia("#hazard", 30000);
  };
  const stored = () =>
    p.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const open = indexedDB.open("taiwan-drive");
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const get = open.result.transaction("learner").objectStore("learner").get("state");
            get.onsuccess = () => {
              resolve(get.result?.state);
              open.result.close();
            };
            get.onerror = () => reject(get.error);
          };
        }),
    );
  return { p, hit, go, start, stored };
}
async function checkVideoChoices(p, question, lang) {
  const choices = p.locator("#exam-options [data-act=exam-answer]:visible:enabled");
  assert.deepEqual(await choices.locator("span").allTextContents(), question[lang].choices);
}

async function checkControls(p, hit, lang) {
  const playing = () =>
    p.waitForFunction(() => {
      const v = document.querySelector("#hazard");
      return v.muted && !v.paused && v.currentTime > 0;
    });
  await playing();
  await hit("exam-play");
  const v = p.locator("#hazard");
  assert.ok(await v.evaluate((player) => player.paused && player.currentTime > 0));
  await p.waitForSelector(`[data-act=exam-play][aria-label="${lang === "en" ? "Play" : "播放"}"]`);
  await hit("exam-play");
  await playing();
  await hit("exam-reset");
  await p.waitForFunction(() => {
    const v = document.querySelector("#hazard");
    return v.paused && !v.seeking && v.currentTime < 0.05;
  });
  assert.equal(await p.locator("#exam-options button:enabled").count(), 3);
}

async function checkPlayback(p) {
  const v = p.locator("#hazard");
  const firstChoice = await p.locator("#exam-options button").first().elementHandle();
  await v.evaluate(async (player) => {
    if (!player.readyState)
      await new Promise((r) => player.addEventListener("loadedmetadata", r, { once: true }));
    player.currentTime = player.duration - 0.18;
    await player.play();
  });
  await p.waitForFunction(() => document.querySelector("#hazard").ended);
  assert.ok(await firstChoice.evaluate((el) => el.isConnected), "playback must not replace the choices");
}

mock("car offline: upfront choices, edit after reload, 50 answers, scoring, export & import", async (t) => {
  const { p, hit, go, start, stored } = await setup(t, "car");
  await start();
  const a = (await stored()).exam;
  assert.equal(a.deadline - a.started, 1800000);
  assert.equal(a.ids.length, 50);
  assert.ok(a.ids.includes("C0316"));
  assert.equal(a.questions.filter((q) => q.media).length, 5);
  await checkVideoChoices(p, a.questions[0], a.lang);
  await checkControls(p, hit, a.lang);
  assert.equal(await p.locator(".correct,.wrong").count(), 0);
  const video = await p.locator("#hazard").elementHandle();
  await p.waitForFunction(() => document.querySelector("#hazard").readyState >= 1);
  await video.evaluate((v) => {
    v.currentTime = 2;
  });
  await p.waitForFunction(() => !document.querySelector("#hazard").seeking);
  for (const [width, height] of [
    [320, 680],
    [740, 740],
    [844, 390],
    [1024, 768],
  ]) {
    await p.setViewportSize({ width, height });
    assert.ok(await video.evaluate((v) => v.isConnected && v.currentTime >= 1.9));
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
    const player = await video.boundingBox();
    const sheet = await p.locator(".exam-map").boundingBox();
    const options = await p.locator("#exam-options").boundingBox();
    if (width === 1024)
      assert.ok(sheet.x >= player.x + player.width, "tablet sheet should be beside the paper");
    if (width === 740 || width === 844)
      assert.ok(options.x >= player.x + player.width, "choices should be beside the clip");
  }
  assert.equal((await stored()).exam.deadline, a.deadline);
  await checkPlayback(p);
  await hit("exam-flag");
  await hit("exam-answer", (a.questions[0].key % 3) + 1);
  // Reload immediately while the next video is still loading. A WebKit
  // cancellation of that load must not turn this attempt into an interruption.
  await p.reload();
  await p.waitForSelector("#hazard");
  await hit("exam-jump", 0);
  await p.waitForSelector('[data-act="exam-answer"][aria-pressed="true"]');
  await hit("exam-answer", a.questions[0].key);
  for (let i = 1; i < 50; i++) {
    if (i < 5) await checkVideoChoices(p, a.questions[i], a.lang);
    const k = a.questions[i].key;
    await hit("exam-answer", i < 43 ? k : (k % 3) + 1);
  }
  await hit("exam-submit");
  await hit("exam-confirm");
  await p.getByText("86 / 100", { exact: true }).waitFor();
  const state = await stored();
  assert.equal(state.exam, null);
  assert.equal(state.events.filter((e) => e.type === "grade").length, 45);
  assert.equal(state.exams.length, 1);
  assert.equal(state.exams[0].flags[0], true);
  assert.equal(state.exams[0].answers[0], a.questions[0].key);
  assert.deepEqual(state.exams[0].score, { blank: 0, correct: 43, passed: true, points: 86 });
  await p.reload();
  await p.getByText("86 / 100", { exact: true }).waitFor();
  await go("settings");
  const file = p.waitForEvent("download");
  await hit("export");
  const backup = await readFile(await (await file).path());
  await hit("erase");
  await hit("destroy");
  await p.waitForSelector(".home");
  await go("settings");
  await p.setInputFiles("#file", { name: "saved.json", buffer: backup, mimeType: "application/json" });
  await hit("merge");
  await p.waitForURL(origin + "#review");
  await go("test");
  await hit("exam-review");
  await p.getByText("86 / 100", { exact: true }).waitFor();
});

mock(
  "motorcycle offline: 10 unique videos, 5 scenarios, resume in English, midnight timeout exactly once",
  async (t) => {
    const { p, hit, go, start, stored } = await setup(t, "moto");
    await start();
    const a = (await stored()).exam;
    assert.equal(a.lang, "en");
    assert.equal(new Set(a.questions.slice(0, 10).map((q) => q.media.sha256)).size, 10);
    assert.ok(a.ids.slice(10, 15).every((id) => id.startsWith("S")));
    assert.equal(a.ids.length, 50);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
    await checkVideoChoices(p, a.questions[0], a.lang);
    await checkControls(p, hit, a.lang);
    await hit("exam-answer", 1);
    await hit("exam-jump", 10);
    await p.locator(".live-paper .illustration img").evaluate((img) => img.decode());
    await hit("exam-answer", a.questions[10].key);
    await hit("exam-leave");
    await hit("exam-away");
    await p.getByText("Exam in progress").waitFor();
    await go("bank");
    assert.equal(await p.locator("#query").count(), 0);
    await p.clock.fastForward(420000);
    await hit("exam-resume");
    await p.locator(".live-paper").waitFor();
    assert.match(await p.locator("[data-clock]").first().innerText(), /^(22|23):/);
    await p.reload();
    await p.waitForSelector(".live-paper");
    await hit("exam-submit");
    await p.clock.fastForward(24 * 60000);
    await p.getByText("Time up", { exact: true }).waitFor();
    const state = await stored();
    assert.equal(state.exams.length, 1);
    assert.equal(state.exams[0].score.blank, 48);
    assert.equal(state.exams[0].ended, a.deadline);
    assert.equal(state.events.filter((e) => e.type === "grade").length, 1);
    await p.reload();
    await p.getByText("Time up", { exact: true }).waitFor();
    assert.equal((await stored()).exams.length, 1);
    // A second paper uses the same offline pack after the date has changed.
    await go("test");
    await p.waitForSelector("[data-act=exam-start]:enabled");
    await start();
    const second = (await stored()).exam;
    assert.notEqual(second.uid, a.uid);
    assert.notEqual(second.date, a.date);
    for (let i = 0; i < 50; i++) {
      if (i < 10) await checkVideoChoices(p, second.questions[i], second.lang);
      const k = second.questions[i].key;
      await hit("exam-answer", i < 42 ? k : (k % 3) + 1);
    }
    await hit("exam-submit");
    await hit("exam-confirm");
    await p.getByText("84 / 100", { exact: true }).waitFor();
    const after = await stored();
    assert.equal(after.exams.length, 2);
    assert.deepEqual(after.exams[0].score, { blank: 0, correct: 42, passed: false, points: 84 });
    assert.equal(after.events.filter((e) => e.type === "grade").length, 41);
  },
);

mock("a damaged clip blocks start, a playback failure interrupts without a score", async (t) => {
  const { p, hit, go, start, stored } = await setup(t, "car");
  const damage = () =>
    p.evaluate(async () => {
      const cache = await caches.open((await caches.keys()).find((k) => k.startsWith("td-hazard-")));
      for (const req of await cache.keys())
        if (req.url.includes("/media/")) await cache.put(req, new Response("bad video"));
    });
  await damage();
  await hit("exam-start");
  await p.waitForSelector("#exam-media .error");
  assert.ok(!(await stored())?.exam);
  assert.equal(await p.locator("[data-clock]").count(), 0);
  disconnected = false;
  await p.context().setOffline(false);
  await hit("exam-remove");
  await hit("exam-purge");
  await p.getByText("離線影片 · 0 / 10").waitFor();
  await hit("exam-download");
  await p.waitForSelector('[data-act="exam-start"]:enabled');
  await start();
  await p.dispatchEvent("#hazard", "error");
  await p.getByText("中斷 · 不計分").waitFor();
  assert.equal((await stored()).exams[0].score, null);
  assert.equal((await stored()).events.length, 0);
  await go("test");
  await p.waitForSelector("[data-act=exam-review]");
});

mock("stale tabs cannot overwrite a choice or double-submit a result", async (t) => {
  const { p, start, hit, stored } = await setup(t, "car");
  await start();
  const other = await p.context().newPage();
  await other.goto(origin + "#exam");
  await other.waitForSelector("#hazard");
  await hit("exam-jump", 5);
  await hit("exam-answer", 2);
  assert.equal((await stored()).exam.answers[5], 2);
  await other.locator("[data-act=exam-flag]").click();
  await other.waitForSelector("[data-act=exam-reload]");
  await hit("exam-submit");
  await p.locator("[data-act=exam-confirm]").evaluate((b) => {
    b.click();
    b.click();
  });
  await p.waitForURL(/#receipt-/);
  await other.reload();
  await other.locator("nav a[href='#test']").first().click();
  await other.waitForSelector("[data-act=exam-review]");
  const state = await stored();
  assert.equal(state.exams.length, 1);
  assert.equal(state.exams[0].answers[5], 2);
  assert.equal(state.events.length, 1);
  assert.equal(state.exams[0].flags[0], false);
  await other.close();
});

mock("expired on return: submit saved answers, expose only blanks actually reviewed", async (t) => {
  const { p, start, hit, stored } = await setup(t, "car");
  await p.selectOption("#exam-lang", "en");
  await p.fill("#exam-date", "2026-06-29");
  await hit("exam-start");
  await p.waitForSelector("#exam-media .error");
  assert.equal(await p.inputValue("#exam-lang"), "en");
  await p.fill("#exam-date", "2026-06-30");
  await start();
  await hit("exam-jump", 6);
  await hit("exam-answer", 3);
  await hit("exam-leave");
  await hit("exam-away");
  await p.waitForSelector("[data-act=exam-resume]");
  const a = (await stored()).exam;
  assert.equal(a.lang, "en");
  // A bank update also invalidates an old reading cursor on the next launch.
  // Its cleanup must never overwrite the timeout transaction.
  await p.evaluate(async (state) => {
    const { write } = await import("./storage.js");
    state.reading = { car: { ids: ["C0240"], revs: ["4ba91ceb8b650823753e9b06"] } };
    await write(state);
  }, await stored());
  await p.goto("about:blank");
  await p.clock.fastForward(31 * 60000);
  await p.goto(origin);
  await p.waitForURL(/#receipt-/);
  const state = await stored();
  assert.equal(state.exam, null);
  assert.equal(state.reading.car, undefined);
  assert.equal(state.exams.length, 1);
  assert.equal(state.exams[0].reason, "timeout");
  assert.equal(state.exams[0].ended, a.deadline);
  assert.equal(state.exams[0].answers[6], 3);
  assert.equal(state.events.length, 1);
  await p.getByText("題庫已更新", { exact: true }).waitFor();
  await hit("close");
  await p.reload();
  await p.waitForSelector("[data-act=exam-detail]");
  assert.equal((await stored()).exams.length, 1);
  await hit("exam-detail", 5);
  await hit("exam-detail", 5);
  assert.deepEqual(
    (await stored()).events.filter((e) => e.type === "glance").map((e) => e.item),
    [a.ids[5]],
  );
});

mock("interrupted receipt records keys viewed, never grades the unscored choices", async (t) => {
  const { p, hit, start, stored } = await setup(t, "car");
  await start();
  const { ids } = (await stored()).exam;
  await hit("exam-jump", 5);
  await hit("exam-answer", 2);
  await hit("exam-jump", 0);
  await p.dispatchEvent("#hazard", "error");
  await p.getByText("中斷 · 不計分").waitFor();
  assert.deepEqual((await stored()).events, []);
  for (const i of [5, 6, 5]) await hit("exam-detail", i);
  const { events } = await stored();
  assert.deepEqual(
    events.map((e) => [e.type, e.item]),
    [["glance", ids[5]], ["glance", ids[6]]],
  );
});

mock("submitted answers leave the remaining queue in the same transaction", async (t) => {
  const { p, go, hit, start, stored } = await setup(t, "car");
  await go("bank");
  await p.fill("#query", "C0316");
  await p.selectOption("#filter", "remaining");
  await hit("filtered");
  await p.click("#launch");
  await p.locator("[data-act=confirm]").waitFor();
  assert.deepEqual((await stored()).sessions.car.ids, ["C0316"]);
  await go("test");
  await start();
  await hit("exam-jump", (await stored()).exam.ids.indexOf("C0316"));
  await hit("exam-answer", 1);
  await hit("exam-submit");
  await hit("exam-confirm");
  await p.waitForURL(/#receipt-/);
  const state = await stored();
  assert.equal(state.events[0].item, "C0316");
  assert.equal(state.sessions.car, undefined);
  await go("home");
  await p.reload();
  await p.locator("[data-act=quick]").waitFor();

  await go("settings");
  const file = p.waitForEvent("download");
  await hit("export");
  const backup = JSON.parse(await readFile(await (await file).path(), "utf8"));
  backup.exams[0].uid = [backup.exams[0].uid];
  await p.setInputFiles("#file", {
    name: "bad-id.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await p.getByText("無法匯入", { exact: true }).waitFor();
});

mock("offline explanations unlock only on scored receipts with matching question revisions", async (t) => {
  const { p, hit, go, start, stored } = await setup(t, "car");
  // Find a reproducible paper against the installed edition. Keep UUIDs and other random draws intact.
  const explanations = await p.evaluate(async () => {
    const { ExamBank } = await import("./pkg/exam_web.js");
    const { questions, videos, explanations } = await (await fetch("./data/bank.json")).json();
    const bank = new ExamBank(JSON.stringify([...questions, ...videos]));
    try {
      for (let seed = 1; seed <= 20000; seed++) {
        const { ids } = JSON.parse(bank.draw("car", "2026-12-29", seed));
        if (!ids.includes("C0466") || !ids.includes("C0562")) continue;
        const random = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = (a) => (a instanceof Uint32Array && a.length === 1 ? a.fill(seed) : random(a));
        return explanations;
      }
      throw Error("Could not draw both flashing signal questions");
    } finally {
      bank.free();
    }
  });
  const noHints = async () => {
    assert.equal(await p.locator(".rationale, .mistake, .tip, a[href*='law.moj.gov.tw']").count(), 0);
    const text = await p.locator("body").textContent();
    for (const lang of ["en", "zh"]) assert.ok(!text.includes(explanations.C0466[lang].why));
  };
  await p.selectOption("#exam-lang", "en");
  await start();
  const { ids, uid } = (await stored()).exam;
  const red = ids.indexOf("C0466");
  const yellow = ids.indexOf("C0562");
  assert.ok(red >= 5 && yellow >= 5);
  await hit("exam-jump", red);
  await noHints();
  await hit("exam-answer", 1);
  await hit("exam-jump", red);
  await p.waitForSelector("[data-act=exam-answer][aria-pressed=true]");
  await noHints();
  await hit("exam-submit");
  await noHints();
  await p.clock.fastForward(31 * 60000);
  await p.getByText("時間到", { exact: true }).waitFor();
  await hit("exam-detail", red);
  const panel = p.locator('.rationale[data-id="C0466"]');
  const wrong = panel.locator("[lang=en]");
  assert.ok((await wrong.innerText()).includes(explanations.C0466.en.why));
  const selected = wrong.locator('.mistake[data-choice="1"]');
  assert.ok(await selected.isVisible());
  assert.ok((await selected.innerText()).includes(explanations.C0466.en.mistakes["1"]));
  const alternative = wrong.locator('details .mistake[data-choice="3"]');
  await alternative.waitFor({ state: "attached" });
  assert.equal(await alternative.isVisible(), false);
  await wrong.locator("details > summary").click();
  await alternative.waitFor();
  assert.ok((await alternative.innerText()).includes(explanations.C0466.en.mistakes["3"]));
  const translation = panel.locator("[lang=zh]");
  assert.equal(await translation.isVisible(), false);
  await panel.locator("details:has([lang=zh]) > summary").click();
  await translation.waitFor();
  assert.ok((await translation.innerText()).includes(explanations.C0466.zh.why));
  assert.equal(await panel.locator("a[href*='law.moj.gov.tw']").getAttribute("href"), explanations.C0466.rule.url);
  await hit("report");
  const report = await p.inputValue("#dialog textarea");
  assert.ok(report.includes("C0466") && report.includes("zh + en"));
  assert.ok(report.includes("v" + explanations.C0466.version));
  assert.ok(!report.includes(uid));
  await hit("close");

  await hit("exam-detail", yellow);
  const blank = p.locator('.rationale[data-id="C0562"] [lang=en]');
  assert.ok((await blank.innerText()).includes(explanations.C0562.en.why));
  assert.equal(await blank.locator(".mistake:visible").count(), 0);
  for (const choice of [1, 2])
    await blank.locator('details .mistake[data-choice="' + choice + '"]').waitFor({ state: "attached" });
  const { exams: [receipt], events } = await stored();
  assert.equal(receipt.reason, "timeout");
  assert.equal(receipt.answers[red], 1);
  assert.equal(receipt.answers[yellow], 0);
  assert.deepEqual(
    events.map((e) => [e.type, e.item]),
    [["grade", "C0466"], ["glance", "C0562"]],
  );

  await go("test");
  await start();
  await p.dispatchEvent("#hazard", "error");
  await p.getByText("中斷 · 不計分").waitFor();
  await hit("exam-detail", red);
  await p.locator(".work h2").filter({ hasText: "C0466" }).waitFor();
  await noHints();

  await go("test");
  await start();
  await hit("exam-jump", red);
  await hit("exam-answer", 2);
  await hit("exam-submit");
  await hit("exam-confirm");
  await hit("exam-detail", red);
  await panel.waitFor();
  assert.equal(await panel.locator(".mistake:visible").count(), 0);
  assert.equal((await stored()).exams[0].reason, "submitted");

  // An older local receipt keeps its original prompt and key even after a bank update.
  const state = await stored();
  state.exams.find((r) => r.uid === uid).questions[red].rev = "000000000000000000000000";
  await p.evaluate(async (state) => {
    const { write } = await import("./storage.js");
    await write(state);
  }, state);
  await p.reload();
  await go("receipt-" + uid);
  await p.getByText("時間到", { exact: true }).waitFor();
  await hit("exam-detail", red);
  await p.locator(".work h2").filter({ hasText: "C0466" }).waitFor();
  assert.equal(await p.locator(".work .choice.correct b").innerText(), "2");
  await noHints();
  await hit("exam-detail", yellow);
  await blank.waitFor();
});

mock("corrected English turns keep their original key and never reveal the note during a paper", async (t) => {
  const { p, hit, go, start, stored } = await setup(t, "moto");
  const row = await p.evaluate(async () => {
    const { ExamBank } = await import("./pkg/exam_web.js");
    const { questions, videos, explanations } = await (await fetch("./data/bank.json")).json();
    const bank = new ExamBank(JSON.stringify([...questions, ...videos]));
    try {
      for (let seed = 1; seed <= 5000; seed++) {
        const { ids } = JSON.parse(bank.draw("moto", "2026-12-29", seed));
        if (!ids.includes("M0578")) continue;
        const random = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = (a) => (a instanceof Uint32Array && a.length === 1 ? a.fill(seed) : random(a));
        return explanations.M0578;
      }
      throw Error("Could not draw M0578");
    } finally {
      bank.free();
    }
  });
  await p.selectOption("#exam-lang", "en");
  await start();
  const { exam } = await stored();
  const pos = exam.ids.indexOf("M0578");
  assert.ok(pos >= 0);
  assert.equal(exam.questions[pos].en.q, row.correctedEnglish.q);
  assert.deepEqual(exam.questions[pos].en.choices, row.correctedEnglish.choices);
  await hit("exam-jump", pos);
  assert.equal(await p.locator(".prompt").innerText(), row.correctedEnglish.q);
  assert.match(await p.locator("#exam-options").innerText(), /The vehicle turning left/);
  assert.equal(await p.locator(".source-warning, .rationale").count(), 0);
  await hit("exam-answer", 2);
  await hit("exam-submit");
  await hit("exam-confirm");
  await hit("exam-detail", pos);
  const card = p.locator('.rationale[data-id="M0578"]');
  await card.waitFor();
  assert.equal(await p.locator(".prompt").innerText(), row.correctedEnglish.q);
  assert.ok((await card.innerText()).includes(row.warning.en));
  assert.equal((await stored()).exams[0].keys[pos], 2);

  await go("test");
  await p.selectOption("#exam-lang", "en");
  await start();
  await p.dispatchEvent("#hazard", "error");
  await p.getByText("Interrupted · Unscored").waitFor();
  // Let WebKit finish reading the first cached clip before switching questions and reloading.
  await p.locator("#receipt-clip video").waitFor({ state: "attached" });
  await hit("exam-detail", pos);
  assert.equal(await p.locator(".rationale").count(), 0);
  assert.ok((await p.locator(".source-warning").innerText()).includes(row.warning.en));

  const state = await stored();
  await p.evaluate(async ({ state, pos, uid }) => {
    const { write } = await import("./storage.js");
    const { questions } = await (await fetch("./data/bank.json")).json();
    state.exams.find((r) => r.uid === uid).questions[pos] = questions.find((q) => q.id === "M0578");
    await write(state);
  }, { state, pos, uid: exam.uid });
  await p.reload();
  await go("receipt-" + exam.uid);
  await hit("exam-detail", pos);
  await p.getByText(/This paper used earlier English wording/).waitFor();
  assert.equal(await p.locator(".choice.correct, .rationale").count(), 0);
  assert.notEqual(await p.locator(".prompt").innerText(), row.correctedEnglish.q);
});
