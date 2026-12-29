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
async function use(t, width = 390) {
  const page = await browser.newPage({ viewport: { width, height: 844 } });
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

test("official inventory, retained artwork and video exclusions", async () => {
  assert.equal(bank.questions.length, 1970);
  assert.equal(bank.videos.length, 136);
  assert.equal(new Set(bank.questions.map((q) => q.id)).size, 1970);
  for (const [key, n] of [
    ["C", 1067],
    ["M", 783],
    ["S", 120],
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
  for (const id of ["C0017", "M0713"]) assert.ok(!bank.questions.some((q) => q.id === id));
});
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
  await p.getByText("答對了", { exact: true }).waitFor();
  await hit("language");
  assert.equal(await p.locator(".prompt").innerText(), prompt);
  await p.reload();
  await p.getByText("Correct", { exact: true }).waitFor();
  await hit("next");
  const next = await p.locator(".prompt").innerText();
  await hit("licence");
  await hit("switch", "moto");
  await p.getByText("0 of 903 answered · 903 left").waitFor();
  await hit("chapter", "scenario");
  await hit("read", "S0001");
  await p.locator(".scene img").evaluate((img) => img.decode());
  await hit("reveal");
  await hit("both");
  assert.equal(await p.locator(".choice small").count(), 3);
  await hit("licence");
  await hit("switch", "car");
  await p.getByText("1 of 1067 answered · 1066 left").waitFor();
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
  await p.getByText("新題 1067").waitFor();
  await go("compare");
  await p.locator(".pair summary").first().click();
  await p.locator(".pair .tip").waitFor();
  await go("home");
  await p.getByText("新題 1065").waitFor();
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
    await p.getByText("答對了", { exact: true }).waitFor();
    await hit("next");
  }
  await p.getByText("5 / 5", { exact: true }).waitFor();
  await go("home");
  await p.getByText("已作答 5 / 903").waitFor();
  await hit("setup");
  await p.selectOption("#setup-topic", "scenario");
  await p.selectOption("#range", "remaining");
  assert.match(await p.locator("#pool-count").innerText(), /115/);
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
  await p.locator("#feedback details summary").first().click();
  await p.locator(".related summary").first().click();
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
