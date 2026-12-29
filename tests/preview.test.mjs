import { test, before, after } from "node:test";
import { strict as assert } from "node:assert";
import { chromium, webkit } from "playwright";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { readBackup } from "../crates/exam-web/static/storage.js";

let server,
  base,
  browser,
  bank,
  disconnected = false;
const root = resolve("dist");
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
};
before(async () => {
  bank = JSON.parse(await readFile(root + "/data/bank.json", "utf8"));
  server = createServer(async (req, res) => {
    if (disconnected) {
      req.socket.destroy();
      return;
    }
    // Exercise the canonical URL behavior of Workers Static Assets during installation.
    if (req.url === "/index.html") return res.writeHead(307, { Location: "/" }).end();
    const path = resolve(root, "." + (req.url === "/" ? "/index.html" : req.url));
    try {
      if (!path.startsWith(root + sep)) throw Error();
      const buf = await readFile(path);
      res.writeHead(200, { "Content-Type": mime[extname(path)] || "application/octet-stream" }).end(buf);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = "http://127.0.0.1:" + server.address().port + "/";
  browser = await (process.env.BROWSER === "webkit" ? webkit : chromium).launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});
async function use(t, width = 390, edition) {
  const page = await browser.newPage({ viewport: { width, height: 844 } });
  if (edition) await page.route("**/data/bank.json", (route) => route.fulfill({ json: edition }));
  page.setDefaultTimeout(process.env.CI ? 30000 : 8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  t.after(async () => {
    await page.context().close();
    assert.deepEqual(errors, []);
  });
  await page.goto(base);
  await page.waitForSelector(".home");
  const hit = (act, val) =>
    page
      .locator('[data-act="' + act + '"]' + (val == null ? "" : '[data-value="' + val + '"]'))
      .first()
      .click();
  const go = async (route) => {
    await page.evaluate((hash) => {
      location.hash = hash;
    }, route);
    await page.waitForURL(base + "#" + route);
    await page.waitForFunction(() => document.querySelector("main").children.length > 0);
  };
  return { page, hit, go };
}
async function goOffline(t, p) {
  await p.getByText("可離線使用", { exact: true }).first().waitFor({ timeout: 30000 });
  // Disconnect the origin itself. WebKit's offline emulation aborts the
  // navigation before its service worker can handle the request.
  disconnected = true;
  t.after(() => {
    disconnected = false;
  });
  if (process.env.BROWSER !== "webkit") await p.context().setOffline(true);
}

test("changed or withdrawn questions retire their entire comparison without hiding other pairs", async (t) => {
  const edition = structuredClone(bank);
  edition.questions = edition.questions.filter((q) => q.id !== "C0003");
  edition.questions.find((q) => q.id === "C0125").rev = "0".repeat(24);
  const { page, go, hit } = await use(t, 390, edition);
  await go("compare");
  await page.locator(".pair").first().waitFor();
  assert.equal(await page.locator(".pair").count(), 1);
  assert.match(await page.locator(".pair summary").innerText(), /C0466/);
  await go("bank");
  await page.fill("#query", "C0002");
  await hit("read", "C0002");
  await hit("reveal");
  await page.locator('#feedback [role="status"]').waitFor();
  // C0002 still has its own explanation, independent of the retired comparison.
  await page.locator('.rationale[data-id="C0002"]').waitFor();
  assert.equal(await page.locator("#feedback > .tip, .related[data-id=C0003]").count(), 0);
  await go("bank");
  await page.fill("#query", "C0125");
  await hit("read", "C0125");
  await hit("reveal");
  await page.locator('#feedback [role="status"]').waitFor();
  assert.equal(await page.locator("#feedback .rationale, #feedback .tip").count(), 0);
  assert.equal(await page.locator('#feedback a[href*="#page="]').count(), 2);
});

test("a restored tab cannot roll back newer progress with its old pagehide journal", async (t) => {
  const { page } = await use(t);
  await page.evaluate(async () => {
    const { write } = await import("./storage.js");
    const saving = write({ lang: "zh" });
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    await saving;
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    await write({ lang: "en" });
  });
  await page.reload();
  await page.locator(".home").waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
});

test("a partial queue recovers the last pending write unless another tab has committed", async (t) => {
  for (const conflict of [false, true]) {
    const { page } = await use(t);
    await page.evaluate(async (conflict) => {
      const { write } = await import("./storage.js");
      const saving = write({ lang: "zh" });
      dispatchEvent(new PageTransitionEvent("pagehide"));
      const key = "taiwan-drive-pending";
      const saved = JSON.parse(sessionStorage.getItem(key));
      await saving;
      // Only the first of two writes reached IndexedDB before navigation.
      saved.target = saved.sequence + 2;
      saved.state.lang = "en";
      if (conflict) saved.writer = crypto.randomUUID();
      sessionStorage.setItem(key, JSON.stringify(saved));
    }, conflict);
    await page.reload();
    await page.locator(".home").waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), conflict ? "zh-Hant-TW" : "en");
  }
});

test("legacy locally saved imports recover without losing valid progress", async (t) => {
  const { page: p, go, hit } = await use(t);
  const { id: item, rev } = bank.questions[0];
  const events = [
    { id: crypto.randomUUID(), at: 1, type: "save", item, rev, value: true },
    { id: crypto.randomUUID(), at: 2, type: "note", item: [item], rev: [rev], text: "🏍️ \uD800" },
  ];
  await p.evaluate(async (events) => {
    const { write } = await import("./storage.js");
    await write({ events });
  }, events);
  await p.reload();
  await p.locator(".home").waitFor();
  await go("review");
  await hit("review-group", "saved");
  await hit("read", item);
  await hit("reveal");
  assert.equal(await p.locator(".note").innerText(), "🏍️ �");
});

test("official inventory, retained artwork and video exclusions", async () => {
  assert.equal(bank.questions.length, 1964);
  assert.equal(bank.videos.length, 136);
  assert.equal(new Set(bank.questions.map((q) => q.id)).size, 1964);
  for (const [key, n] of [
    ["C", 1062],
    ["M", 783],
    ["S", 119],
  ]) {
    const rows = bank.questions.filter((q) => q.id.startsWith(key));
    assert.equal(rows.length, n);
    for (const row of rows) {
      assert.match(row.rev, /^[a-f0-9]{24}$/);
      for (const lang of ["zh", "en"]) {
        assert.ok(row[lang].q.trim());
        assert.ok(row[lang].choices[row.key - 1].trim());
      }
    }
  }
  const exclusions = Object.values(bank.holds).flat();
  for (const id of ["C0017", "M0713", "C0062", "C0240", "C0244", "C0258", "C0505", "S0082"]) {
    assert.ok(!bank.questions.some((q) => q.id === id));
    assert.ok(exclusions.some((q) => q.id === id && q.reason && q.zh_page && q.en_page));
  }
});
async function assertCorrectFeedback(page, q, lang = "zh") {
  // Random practice can draw a disputed question. Its heading identifies the
  // official key even when the learner selected the keyed answer.
  const flagged = bank.explanations[q.id].warning;
  const expected = lang === "zh" ? (flagged ? "題庫答案" : "答對了") : (flagged ? "Official key" : "Correct");
  const heading = page.locator('#feedback [role="status"] h2');
  assert.equal(await heading.innerText(), expected, q.id);
  assert.equal(await heading.evaluate((el) => el.classList.contains("error")), false, q.id);
  assert.equal(await page.locator(".options .choice.correct b").innerText(), String(q.key), q.id);
}

test("install, offline cold reload, car guess, resume, motorcycle artwork and licence isolation", async (t) => {
  const { page: p, hit, go } = await use(t);
  await goOffline(t, p);
  await p.reload();
  await hit("quick");
  const prompt = await p.locator(".prompt").innerText();
  const id = (await p.locator(".work .row small").innerText()).split(" · ").pop();
  const q = bank.questions.find((q) => q.id === id);
  await hit("choice", (q.key % 3) + 1);
  await hit("choice", q.key);
  await hit("unsure");
  await hit("save");
  await hit("confirm");
  await assertCorrectFeedback(p, q);
  await hit("language");
  assert.equal(await p.locator(".prompt").innerText(), prompt);
  await p.reload();
  await assertCorrectFeedback(p, q, "en");
  await hit("next");
  const next = await p.locator(".prompt").innerText();
  await hit("licence");
  await hit("switch", "moto");
  await p.getByText("0 of 902 answered · 902 left").waitFor();
  await hit("chapter", "scenario");
  await hit("read", "S0001");
  await p.locator(".scene img").evaluate((img) => img.decode());
  await hit("reveal");
  await hit("both");
  assert.equal(await p.locator(".choice small").count(), 3);
  await hit("licence");
  await hit("switch", "car");
  await p.getByText("1 of 1062 answered · 1061 left").waitFor();
  await p.locator('.first a[href="#study"]').click();
  assert.equal(await p.locator(".prompt").innerText(), next);
  await go("review");
  await p.locator('[data-act="last"]').waitFor();
  for (const [k, n] of [
    ["unsure", "1"],
    ["wrong", "0"],
    ["saved", "1"],
  ]) {
    assert.equal(await p.locator('[data-act="review-group"][data-value="' + k + '"] b').innerText(), n);
  }
  await hit("last");
  await p.locator("#launch").click();
  await hit("reveal");
  await hit("next");
  await p.getByText("Unscored set.").waitFor();
  await go("review");
  await p.getByText("1 of 1 correct · 0 assisted").waitFor();
  await p.locator('main a[href="#study"]').click();
  assert.equal(await p.locator(".prompt").innerText(), next);
});

test("installed names, icons and naming credit are available offline", async (t) => {
  const { page: p, hit } = await use(t);
  await goOffline(t, p);
  await p.reload();
  const manifest = await p
    .locator('link[rel="manifest"]')
    .evaluate(async (link) => (await fetch(link.href)).json());
  const appleTitle = p.locator('meta[name="apple-mobile-web-app-title"]');
  assert.equal(manifest.name, "雞駕久—台灣考駕照");
  assert.equal(manifest.short_name, "雞駕久");
  assert.equal(await p.title(), manifest.name);
  assert.equal(await appleTitle.getAttribute("content"), manifest.short_name);
  assert.match(await p.locator(".brand").innerText(), /雞駕久\s*GEDUI/);
  assert.match(await p.locator('footer a[href="https://github.com/rschiang"]').innerText(), /@rschiang/);
  await hit("language");
  assert.equal(manifest.name_localized.en, "GEDUI - Taiwan Driver License Mocking Test");
  assert.equal(await p.title(), manifest.name_localized.en);
  assert.equal(manifest.short_name_localized.en, "GEDUI");
  assert.equal(await appleTitle.getAttribute("content"), manifest.short_name_localized.en);

  const icons = await p.evaluate(async (icons) => {
    const touch = document.querySelector('link[rel="apple-touch-icon"]');
    icons.push({ src: touch.href, sizes: touch.sizes.value });
    return Promise.all(
      icons.map(async ({ src, sizes }) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return { src, sizes, actual: `${img.naturalWidth}x${img.naturalHeight}` };
      }),
    );
  }, manifest.icons);
  for (const { src, sizes, actual } of icons) if (sizes !== "any") assert.equal(actual, sizes, src);
});

test("home screen guide works offline in both languages on a narrow phone", async (t) => {
  const { page: p, hit, go } = await use(t, 320);
  const guide = 'a[href="#install"]';
  const main = p.locator("main");
  const english = "Add to your home screen";
  async function checkGuide(title, share) {
    await main.getByRole("heading", { name: title, exact: true }).waitFor();
    const text = await main.innerText();
    for (const term of [/iPhone/, /iPad/, /Safari/, /Android/, /Chrome/, /雞駕久/, share])
      assert.match(text, term);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), title);
  }
  await goOffline(t, p);
  await p.locator("footer").locator(guide).click();
  await p.waitForURL(base + "#install");
  await p.reload();
  await checkGuide("加入手機主畫面", /分享/);
  await hit("language");
  await checkGuide(english, /share/i);

  await go("settings");
  await main.locator(guide).click();
  await main.getByRole("heading", { name: english }).waitFor();
  await go("home");
  await p.locator(".home").waitFor();
  await hit("status");
  await p.locator("dialog").locator(guide).click();
  await p.locator("dialog").waitFor({ state: "hidden" });
  await main.getByRole("heading", { name: english }).waitFor();
});

test("topic drill with fewer matches, notes and duplicate-safe portable backup", async (t) => {
  const { page: p, go, hit } = await use(t, 1200);
  await go("bank");
  await p.fill("#query", "Ｃ０００１");
  await p.locator('[data-act="read"][data-value="C0001"]').waitFor();
  assert.equal(await p.locator(".item").count(), 1);
  await hit("filtered");
  await p.selectOption("#quantity", "20");
  assert.match(await p.locator("#launch").innerText(), /1 題/);
  await p.click("#launch");
  await hit("choice", 1);
  await hit("confirm");
  await hit("save");
  await hit("note");
  await p.fill("#text", "Review <mark> on the bus");
  await p.click("#note button");
  await hit("next");
  await p.getByText("本組完成").waitFor();
  await go("settings");
  const download = p.waitForEvent("download");
  await hit("export");
  const backup = await download;
  const raw = await readFile(await backup.path(), "utf8");
  assert.equal(readBackup(raw).length, 3);
  const second = await use(t);
  for (const expected of [3, 0]) {
    await second.go("settings");
    await second.page.setInputFiles("#file", {
      name: "backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(raw),
    });
    await second.page.getByText("將新增 " + expected + " 筆紀錄。", { exact: false }).waitFor();
    await second.hit("merge");
    await second.page.locator('[data-act="review-group"]').first().waitFor();
  }
  await second.hit("review-group", "wrong");
  await second.hit("read", "C0001");
  await second.hit("reveal");
  assert.equal(await second.page.locator(".note").innerText(), "Review <mark> on the bus");
  assert.throws(() => readBackup('{"format":"taiwan-drive/1","events":[{}]}'));
});

test("ungraded walkthrough, comparison, recall and narrow screen", async (t) => {
  const { page: p, hit, go } = await use(t, 320);
  await go("test");
  await hit("demo");
  await hit("flag");
  await hit("demo-choice", 2);
  await hit("jump", 1);
  await hit("jump", 0);
  await hit("demo-choice", 1);
  await hit("hand-in");
  await hit("submit-demo");
  assert.equal(await p.locator(".result").count(), 3);
  await go("home");
  await p.getByText("新題 1062").waitFor();
  await go("compare");
  await p.locator(".pair summary").first().click();
  await p.locator(".pair .tip").waitFor();
  const breakdown = p.locator(".pair .breakdown").first();
  await breakdown.locator("> summary").click();
  await breakdown.locator('.rationale[data-id="C0466"]').waitFor();
  assert.equal(await breakdown.locator("li").count(), 3);
  await p.uncheck("#tips");
  assert.equal(await p.locator(".pair[open]").count(), 1);
  assert.equal(await p.locator(".breakdown[open]").count(), 1);
  assert.equal(await p.locator(".pair .tip:visible").count(), 0);
  await p.check("#tips");
  await p.locator(".pair .tip").waitFor();
  await go("home");
  await p.getByText("新題 1060").waitFor();
  await hit("setup");
  await p.selectOption("#mode", "recall");
  await p.selectOption("#range", "revealed");
  await p.click("#launch");
  await hit("reveal");
  await hit("next");
  await hit("reveal");
  await hit("next");
  await p.getByText("本組不計分。").waitFor();
  for (const route of ["home", "bank", "review", "sources", "settings", "test", "clips", "compare"]) {
    await go(route);
    await p.waitForFunction(() => location.hash.slice(1) !== "home" || !!document.querySelector(".home"));
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route);
    assert.equal(
      await p.evaluate(() =>
        [...document.querySelectorAll("a[href]")].some((a) => a.getAttribute("href") === "undefined"),
      ),
      false,
    );
  }
});

test("motorcycle graded sets survive immediate reload and resume the remaining pool without repeats", async (t) => {
  const { page: p, hit, go } = await use(t, 960);
  await hit("licence");
  await hit("switch", "moto");
  await p.getByText("普通重型機車筆試").waitFor();
  await hit("setup");
  await p.selectOption("#setup-topic", "scenario");
  await p.selectOption("#range", "remaining");
  await p.selectOption("#quantity", "5");
  await p.click("#launch");
  const seen = new Set();
  async function readId() {
    const id = (await p.locator(".work .row small").innerText()).split(" · ").pop();
    assert.ok(id.startsWith("S"));
    assert.ok(!seen.has(id));
    seen.add(id);
    return id;
  }
  for (let i = 0; i < 5; i++) {
    const id = await readId();
    const q = bank.questions.find((q) => q.id === id);
    await p.locator(".illustration img").evaluate((img) => img.decode());
    await hit("choice", q.key);
    await hit("confirm");
    if (i === 0) await p.reload();
    await assertCorrectFeedback(p, q);
    await hit("next");
  }
  await p.getByText("5 / 5", { exact: true }).waitFor();
  await go("home");
  await p.getByText("已作答 5 / 902").waitFor();
  await hit("setup");
  await p.selectOption("#setup-topic", "scenario");
  await p.selectOption("#range", "remaining");
  assert.match(await p.locator("#pool-count").innerText(), /114/);
  await p.click("#launch");
  await readId();
});

test("similar items and reading do not replace an active practice cursor", async (t) => {
  const { page: p, go, hit } = await use(t, 1366);
  await hit("quick");
  const prompt = await p.locator(".prompt").innerText();
  await go("bank");
  await p.fill("#query", "C0125");
  await hit("read", "C0125");
  await hit("reveal");
  await p.locator("#feedback .similar > summary").click();
  await p.locator(".related > summary").first().click();
  await p.locator(".related [data-act=save]").first().click();
  await go("home");
  await p.locator('main a[href="#study"]').click();
  assert.equal(await p.locator(".prompt").innerText(), prompt);
  await go("bank");
  await p.locator('main a[href="#read"]').click();
  await p.getByText("正確觀念與態度 · C0125").waitFor();
  await go("review");
  assert.equal(await p.locator('[data-act="review-group"][data-value="saved"] b').innerText(), "1");
});

test("backup fields must survive replay as Rust strings", async (t) => {
  const { page: p, go, hit } = await use(t);
  const { id: item, rev } = bank.questions[0];
  const note = { id: crypto.randomUUID(), at: 1, item, rev, type: "note", text: "筆記 🏍️" };
  const backup = (changes) => JSON.stringify({ format: "taiwan-drive/1", events: [{ ...note, ...changes }] });
  assert.deepEqual(readBackup(backup({})), [note]);
  for (const bad of [{ item: [item] }, { rev: [rev] }, { text: "\uD800" }, { text: "\uDC00" }])
    assert.throws(() => readBackup(backup(bad)));

  await go("settings");
  await p.setInputFiles("#file", {
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from(backup({ item: [item] })),
  });
  await p.getByText("無法匯入", { exact: true }).waitFor();
  await hit("close");
  await hit("language");
  await p.reload();
  await p.getByRole("heading", { name: "Settings & backup" }).waitFor();
});

test("merge preserves drafts and open feedback while dropping newly answered items", async (t) => {
  const { page: p, go, hit } = await use(t);
  const current = async () => (await p.locator(".work .row small").innerText()).split(" · ").pop();
  async function merge(rows) {
    await go("settings");
    const events = rows.map(({ id, rev, key }) => ({
      id: crypto.randomUUID(),
      at: 1,
      item: id,
      rev,
      type: "grade",
      choice: key,
      language: "zh",
      assisted: false,
      unsure: false,
    }));
    await p.setInputFiles("#file", {
      name: "progress.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ format: "taiwan-drive/1", events })),
    });
    await hit("merge");
    await p.locator('main a[href="#study"]').click();
  }

  await go("bank");
  await p.fill("#query", "C000");
  await p.selectOption("#filter", "remaining");
  await hit("filtered");
  await p.click("#launch");
  const rows = bank.questions.filter((q) => q.id.startsWith("C000"));
  const first = await current();
  await hit("choice", 2);
  await hit("unsure");
  await merge([]);
  assert.equal(await current(), first);
  for (const act of ["choice", "unsure"])
    await p.waitForSelector('[data-act="' + act + '"][aria-pressed=true]');
  await merge(rows.filter((q) => q.id === first));
  const second = await current();
  assert.notEqual(second, first);
  assert.equal(await p.locator(".work [aria-pressed=true]").count(), 0);
  await hit("choice", 1);
  await hit("confirm");
  await merge(rows.filter((q) => q.id !== second && q.id !== first));
  await p.reload();
  assert.equal(await current(), second);
  await p.getByText("1 / 1", { exact: true }).waitFor();
  await hit("next");
  await p.getByText("本組完成").waitFor();
});

test("fresh recall supports replay and drops questions revealed elsewhere", async (t) => {
  const { page: p, go, hit } = await use(t);
  await go("bank");
  await p.fill("#query", "C0001");
  await p.selectOption("#filter", "fresh");
  await hit("filtered");
  await p.selectOption("#mode", "recall");
  await p.click("#launch");
  await hit("reveal");
  await hit("next");
  await hit("repeat");
  await hit("reveal");
  await hit("next");
  await p.getByText("本組不計分。").waitFor();

  await go("bank");
  await p.fill("#query", "C0002");
  await hit("filtered");
  await p.click("#launch");
  await p.locator("[data-act=confirm]").waitFor();
  await go("bank");
  await hit("read", "C0002");
  await hit("reveal");
  await go("home");
  await p.locator("[data-act=quick]").waitFor();
});

test("a paused drill retains its completed answers when only ineligible questions remain", async (t) => {
  const { page: p, hit, go } = await use(t);
  await go("bank");
  await p.fill("#query", "C000");
  await p.selectOption("#filter", "fresh");
  await hit("filtered");
  await p.selectOption("#quantity", "custom");
  await p.fill("#custom", "2");
  await p.click("#launch");
  const current = async () => (await p.locator(".work .row small").innerText()).split(" · ").pop();
  const first = await current();
  await hit("choice", 1);
  await hit("confirm");
  await hit("next");
  const second = await current();
  await go("bank");
  await hit("read", second);
  await hit("reveal");
  await go("review");
  await p.reload();
  await p.locator("[data-act=review-group]").first().waitFor();
  assert.equal(await p.locator(".result [data-act=single]").count(), 1);
  assert.equal(await p.locator(".result [data-act=single]").getAttribute("data-value"), first);
  assert.equal(await p.locator('main a[href="#study"]').count(), 0);
});

test("erasing progress clears motorcycle-only filters before returning to the car bank", async (t) => {
  const { page: p, hit, go } = await use(t);
  await hit("licence");
  await hit("switch", "moto");
  await hit("chapter", "scenario");
  await p.fill("#query", "S0055");
  await hit("read", "S0055");
  await hit("reveal");
  await go("settings");
  await hit("erase");
  await hit("destroy");
  await p.locator(".home").waitFor();
  await go("bank");
  assert.equal(await p.locator("#query").inputValue(), "");
  await p.locator('[data-act=read][data-value="C0001"]').waitFor();
});

test("zoom identifies the displayed diagram in comparisons and related answers", async (t) => {
  const { page: p, go, hit } = await use(t);
  async function zoom(card, id) {
    const button = p.locator(card + " [data-act=zoom]").first();
    const src = await button.locator("img").getAttribute("src");
    await button.click();
    assert.equal(await p.locator("#dialog-title").innerText(), id);
    assert.equal(await p.locator("#dialog .zoom").getAttribute("src"), src);
    await hit("close");
  }

  // Leave a different question paused in the drill.
  await go("bank");
  await p.fill("#query", "C0001");
  await hit("filtered");
  await p.click("#launch");
  await p.locator(".work").waitFor();
  await go("compare");
  await p.locator(".pair summary").filter({ hasText: "C0125" }).click();
  await zoom(".pair[open]", "C0125");

  await go("bank");
  await p.fill("#query", "C0125");
  await hit("read", "C0125");
  await hit("reveal");
  await p.locator("#feedback .similar > summary").click();
  await p.locator('.related[data-id="C0126"] > summary').click();
  await zoom('.related[data-id="C0126"]', "C0126");
});

test("the packaged explanations match the reviewed study revisions and both sets of choices", async () => {
  const content = JSON.parse(await readFile("data/explanations.json", "utf8"));
  assert.deepEqual(bank.explanations, content);
  assert.deepEqual(Object.keys(content).sort(), bank.questions.map((q) => q.id).sort());
  assert.equal(Object.keys(content).length, 1964);
  const questionFiles = new Set(Object.values(bank.sources).flat().map((source) => source.url));
  for (const [id, row] of Object.entries(content)) {
    const q = bank.questions.find((q) => q.id === id);
    assert.equal(row.rev, q.rev);
    assert.equal(row.key, q.key);
    if (row.rule === "officialQuestion") {
      assert.ok(row.guidance?.en.trim() && row.guidance?.zh.trim(), id);
      const guide = new URL(row.guidance.url);
      assert.equal(guide.protocol, "https:", id);
      guide.hash = "";
      assert.ok(!questionFiles.has(guide.href), id);
    }
    for (const lang of ["zh", "en"]) {
      assert.ok(row[lang].why.trim() && row[lang].tip.trim(), id);
      assert.deepEqual(Object.keys(row[lang].mistakes), [1, 2, 3].filter((n) => n !== q.key).map(String));
      assert.equal(new Set(Object.values(row[lang].mistakes)).size, 2, id);
      if (row.warning) assert.ok(row.warning[lang].trim(), id);
    }
    if (row.correctedEnglish) {
      assert.ok(row.warning, id);
      assert.equal(row.correctedEnglish.choices.length, 3);
      // Some translations correct only the prompt, leaving all three choices intact.
      assert.ok(row.correctedEnglish.q.trim(), id);
      assert.notDeepEqual(
        [row.correctedEnglish.q, row.correctedEnglish.choices],
        [q.en.q, q.en.choices],
        id,
      );
    }
    assert.ok(row.related.every((other) => other !== id && content[other]));
  }
});

test("the comparison shortcut opens a recall set with no explanations until reveal", async (t) => {
  const { page: p, hit, go } = await use(t);
  await go("compare");
  await hit("review-group", "explained");
  assert.equal(await p.inputValue("#filter"), "explained");
  await hit("filtered");
  await p.selectOption("#mode", "recall");
  await p.click("#launch");
  await p.locator(".work").waitFor();
  assert.equal(await p.locator(".rationale").count(), 0);
  await hit("reveal");
  await p.locator(".rationale").waitFor();
  await hit("next");
  assert.equal(await p.locator(".rationale").count(), 0);
});

test("practice gives feedback on the selected mistake, correct guesses and versioned corrections", async (t) => {
  const { page: p, hit, go } = await use(t);
  await go("bank");
  await p.selectOption("#filter", "explained");
  assert.equal(await p.locator("#results .item").count(), 12);
  assert.equal(await p.locator("#results h2").innerText(), "1062 題");
  await p.fill("#query", "C0466");
  assert.equal(await p.locator("#results .item").count(), 1);
  assert.equal(await p.locator(".rationale, .mistake, .tip").count(), 0);
  await hit("filtered");
  assert.equal(await p.inputValue("#range"), "explained");
  await p.selectOption("#set-lang", "en");
  await p.click("#launch");
  await hit("choice", 3);
  assert.equal(await p.locator(".rationale, .mistake, .tip").count(), 0);
  await hit("confirm");
  const card = p.locator('.rationale[data-id="C0466"]');
  const row = bank.explanations.C0466;
  await card.locator('[lang=en]').waitFor();
  assert.ok((await card.innerText()).includes(row.en.why));
  assert.match(await card.locator(".mistake:visible").innerText(), /Your choice · 3/);
  assert.ok((await card.innerText()).includes(row.en.mistakes[3]));
  await card.locator("details > summary").click();
  assert.ok((await card.innerText()).includes(row.en.mistakes[1]));
  assert.equal(await card.locator("a").getAttribute("href"), row.rule.url);
  await hit("both");
  await card.locator('[lang=zh]').waitFor();
  assert.ok((await card.innerText()).includes(row.zh.mistakes[3]));
  await hit("note");
  await p.fill("#text", "private comment");
  await p.click("#note button");
  await p.locator("details:has([data-act=report]) > summary").click();
  await hit("report");
  const report = await p.inputValue("#dialog textarea");
  for (const value of ["C0466", row.rev, "v" + row.version, row.checked, "zh + en"])
    assert.ok(report.includes(value));
  assert.ok(!report.includes("private comment"));
  await hit("close");
  await hit("next");
  await go("bank");
  await p.fill("#query", "C0562");
  await hit("filtered");
  await p.click("#launch");
  await hit("choice", 3);
  await hit("unsure");
  await hit("confirm");
  await p.locator('.rationale[data-id="C0562"]').waitFor();
  await p.getByText("已加入不確定清單").waitFor();
  assert.equal(await p.locator(".rationale .mistake:visible").count(), 0);
  await p.locator(".rationale summary").click();
  assert.equal(await p.locator(".rationale .mistake:visible").count(), 2);
});

test("offline illustrated explanations at 320px keep tips optional and related answers behind a reveal", async (t) => {
  const { page: p, hit, go } = await use(t, 320);
  await goOffline(t, p);
  await p.reload();
  await hit("licence");
  await hit("switch", "moto");
  await go("bank");
  await p.selectOption("#filter", "explained");
  assert.equal(await p.locator("#results .item").count(), 12);
  assert.equal(await p.locator("#results h2").innerText(), "902 題");
  await p.fill("#query", "S0055");
  await hit("read", "S0055");
  await p.locator(".scene img").evaluate((img) => img.decode());
  assert.equal(await p.locator(".rationale, .mistake, .tip").count(), 0);
  await hit("reveal");
  const card = p.locator('.rationale[data-id="S0055"]');
  const row = bank.explanations.S0055;
  await card.locator(".tip").waitFor();
  assert.ok((await card.innerText()).includes(row.zh.why));
  await go("settings");
  await p.uncheck("#tips");
  await go("read");
  await hit("both");
  await p.reload();
  await card.locator('[lang=en]').waitFor();
  assert.equal(await p.locator(".tip").count(), 0);
  assert.ok((await card.innerText()).includes(row.en.why));
  assert.equal(await p.locator(".rationale").count(), 1);
  await p.addStyleTag({ content: "html { font-size: 125% !important; }" });
  for (const lang of ["zh", "en"]) {
    const text = card.locator('[lang=' + lang + ']');
    await text.locator("summary").click();
    for (const reason of Object.values(row[lang].mistakes)) assert.ok((await text.innerText()).includes(reason));
  }
  await p.locator(".similar > summary").click();
  const related = p.locator('.related[data-id="C0153"]');
  assert.equal(await related.locator(".rationale").count(), 0);
  await related.locator("> summary").click();
  await related.locator('.rationale[data-id="C0153"] [lang=en]').waitFor();
  assert.equal(await p.locator(".tip").count(), 0);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await hit("licence");
  await hit("switch", "car");
  await go("bank");
  await p.selectOption("#filter", "revealed");
  await p.locator('[data-act="read"][data-value="C0153"]').waitFor();
  assert.equal(await p.locator("#results .item").count(), 1);
});

test("a disputed key gets a bilingual source note only after reveal", async (t) => {
  const { page: p, hit, go } = await use(t, 320);
  await go("bank");
  await p.selectOption("#filter", "source_notes");
  const flagged = bank.questions.filter((q) => q.id.startsWith("C") && bank.explanations[q.id].warning);
  assert.equal(await p.locator("#results h2").innerText(), flagged.length + " 題");
  await p.fill("#query", "C0221");
  await hit("read", "C0221");
  assert.equal(await p.locator(".source-warning").count(), 0);
  await hit("reveal");
  await hit("both");
  const card = p.locator('.rationale[data-id="C0221"]');
  for (const lang of ["zh", "en"]) {
    const language = card.locator(".reason[lang=" + lang + "]");
    assert.ok((await language.locator(".source-warning").innerText()).includes(bank.explanations.C0221.warning[lang]));
    assert.match(await language.locator("h3").innerText(), /題庫答案|Official key/);
  }
  assert.match(await card.locator("a").getAttribute("href"), /flno=185$/);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test("a corrected English choice is visible before grading, with a page reference and original key after", async (t) => {
  const { page: p, go, hit } = await use(t, 320);
  await hit("licence");
  await hit("switch", "moto");
  await go("bank");
  await p.fill("#query", "Release the throttle and apply both");
  assert.equal(await p.locator('[data-act="read"][data-value="S0040"]').count(), 1);
  await p.fill("#query", "Open the throttle and brake the front");
  assert.equal(await p.locator('[data-act="read"][data-value="S0040"]').count(), 0);
  await p.fill("#query", "S0040");
  await hit("filtered");
  await p.selectOption("#set-lang", "en");
  await p.click("#launch");
  const original = bank.questions.find((q) => q.id === "S0040");
  assert.match(original.en.choices[2], /^Open the throttle/);
  assert.match(await p.locator(".options").innerText(), /Release the throttle/);
  assert.doesNotMatch(await p.locator(".options").innerText(), /Open the throttle/);
  assert.equal(await p.locator(".source-warning, .rationale").count(), 0);
  await hit("choice", 3);
  await hit("confirm");
  const card = p.locator('.rationale[data-id="S0040"]');
  assert.match(await card.locator(".source-warning").innerText(), /Release the throttle/);
  assert.match(await card.locator("h3").innerText(), /Official key · 3/);
  const ref = bank.sources.scenario.find((s) => s.language === "en");
  assert.equal(await card.locator('a[href*="#page=40"]').getAttribute("href"), ref.url + "#page=" + original.en.page);
  assert.equal(await card.locator('a[href*="freeway.gov.tw"]').getAttribute("href"), bank.explanations.S0040.guidance.url);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

// Optional exhaustive pass for bank updates. A full mobile walkthrough takes
// longer than the sample cases above, especially on WebKit.
if (process.env.FULL_EXPLANATION_AUDIT === "1") {
  test("all bilingual explanations render offline at phone width", async (t) => {
    const { page, hit, go } = await use(t, 320);
    await goOffline(t, page);
    await page.reload();
    await page.waitForSelector(".home");
    for (const licence of ["car", "moto"]) {
      if (licence === "moto") {
        await hit("licence");
        await hit("switch", "moto");
        await hit("language");
      }
      await go("bank");
      await page.selectOption("#filter", "explained");
      await hit("read");
      await page.waitForSelector("[data-act=reveal]");
      const expected = bank.questions
        .filter((q) => q.id.startsWith("C") === (licence === "car"))
        .map((q) => q.id);
      assert.ok(expected.length > 0);
      const seen = await page.evaluate(async (total) => {
        const { questions, explanations } = await (await fetch("./data/bank.json")).json();
        const byId = new Map(questions.map((q) => [q.id, q]));
        const find = (selector) => document.querySelector(selector);
        const click = (act) => find('[data-act="' + act + '"]').click();
        const ids = [];
        for (let n = 0; n < total; n++) {
          if (find(".rationale, .source-warning")) throw Error("Premature reveal at item " + (n + 1));
          click("reveal");
          click("both");
          const panel = find(".rationale");
          const id = panel.dataset.id;
          const row = explanations[id];
          const question = byId.get(id);
          ids.push(id);
          for (const lang of ["zh", "en"]) {
            const reason = panel.querySelector('.reason[lang="' + lang + '"]');
            reason.querySelector("details").open = true;
            const { why, tip, mistakes } = row[lang];
            for (const text of [why, tip, ...Object.values(mistakes), row.warning?.[lang]]) {
              if (text && !reason.textContent.includes(text)) throw Error(id + " missing " + text);
            }
            const shown = (lang === "en" && row.correctedEnglish) || question[lang];
            if (!find(".study-text").textContent.includes(shown.q)) throw Error(id + " prompt " + lang);
            const options = document.querySelectorAll(".options .choice");
            for (const [index, choice] of shown.choices.entries()) {
              if (!options[index].textContent.includes(choice)) throw Error(id + " " + lang + " choice " + (index + 1));
            }
          }
          if (find(".options .choice.correct b").textContent !== String(question.key)) throw Error(id + " key");
          const links = [...panel.querySelectorAll("a")].map((a) => a.getAttribute("href"));
          for (const url of [row.rule.url, row.guidance?.url]) {
            if (url && !links.includes(url)) throw Error(id + " missing " + url);
          }
          if (row.rule === "officialQuestion" && !links.some((url) => url.includes("#page=")))
            throw Error(id + " missing source page");
          if (document.documentElement.scrollWidth > innerWidth) throw Error(id + " horizontal overflow");
          if (n + 1 < total) click("next");
          // Let the browser commit queued progress writes between batches.
          if ((n + 1) % 25 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
        }
        return ids;
      }, expected.length);
      assert.deepEqual(seen.sort(), expected.sort());
      await go("bank");
    }
  });
}
