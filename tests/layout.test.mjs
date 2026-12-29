import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { chromium, webkit } from "playwright";

const root = resolve("dist");
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
};
const server = createServer(async (req, res) => {
  const file = resolve(root, "." + (req.url === "/" ? "/index.html" : req.url));
  try {
    if (!file.startsWith(root + sep)) throw Error();
    const data = await readFile(file);
    res.writeHead(200, { "Content-Type": mime[extname(file)] || "application/octet-stream" }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
let browser;
before(async () => {
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  browser = await (process.env.BROWSER === "webkit" ? webkit : chromium).launch();
});
after(async () => {
  await browser?.close();
  server.close();
});

const cover = { width: 320, height: 680 };
const phone = { width: 390, height: 844 };
const unfolded = { width: 740, height: 760 };
const tablet = { width: 1024, height: 768 };
const action = (name) => `[data-act="${name}"]`;

async function resize(page, viewport) {
  await page.setViewportSize(viewport);
  const layout = await page.evaluate(async () => {
    await new Promise((ready) => requestAnimationFrame(() => requestAnimationFrame(ready)));
    const root = document.documentElement;
    const clipped = [];
    // A wrapper with overflow hidden can conceal a broken layout from scrollWidth.
    for (const el of document.querySelectorAll(
      "header a, header button, main button, main select, main input, main img, dialog[open] :is(button,select)",
    )) {
      const rect = el.getBoundingClientRect();
      if (rect.width && (rect.left < -1 || rect.right > root.clientWidth + 1))
        clipped.push(el.id || el.dataset.act || el.tagName);
    }
    return { width: root.clientWidth, content: root.scrollWidth, clipped };
  });
  const label = page.url() + " at " + viewport.width + " px";
  assert.ok(layout.content <= layout.width + 1, `${label} scrolls horizontally to ${layout.content} px`);
  assert.deepEqual(layout.clipped, [], label);
}

for (const lang of ["zh", "en"]) {
  test(`${lang} touch layouts keep controls reachable and an illustrated answer intact while folding`, async (t) => {
    const page = await browser.newPage({
      viewport: phone,
      hasTouch: true,
      colorScheme: lang === "en" ? "dark" : "light",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    t.after(async () => {
      await page.context().close();
      assert.deepEqual(errors, []);
    });
    page.setDefaultTimeout(process.env.CI ? 30000 : 6000);
    await page.goto("http://127.0.0.1:" + server.address().port + "/");
    await page.locator(action("quick")).waitFor();
    if (lang === "en") await page.locator(action("language")).tap();
    assert.equal((await page.locator("html").getAttribute("lang")).split("-")[0], lang);

    // A new learner has nothing to review yet. Offer a route to questions.
    await page.locator(action("last")).tap();
    await page.locator('dialog a[href="#bank"]').waitFor();
    assert.equal(await page.locator("#launch").count(), 0);
    await page.locator('dialog [data-act="close"]').tap();

    for (const [route, control] of [
      ["", action("quick")],
      ["test", "#exam-lang"],
      ["settings", "#theme"],
      ["bank", "#query"],
    ]) {
      if (route) await page.locator(`a[href="#${route}"]:visible`).first().tap();
      const target = page.locator(control);
      await target.waitFor();
      if (route === "test") {
        assert.equal(await page.locator("#exam-date").count(), 1);
      }
      for (const size of [tablet, unfolded, cover]) {
        await resize(page, size);
        for (const field of await page.locator("main select, #exam-date").all()) {
          const id = await field.getAttribute("id");
          assert.ok((await field.boundingBox()).height >= 44, "small touch target " + id);
        }
        // Trial taps also check that sticky controls don't intercept the hit.
        await target.tap({ trial: true });
      }
    }

    // Use a real road sign with three long answers, independent of draw order.
    await page.fill("#query", "C0772");
    await page.locator('[data-act="read"][data-value="C0772"]').waitFor();
    await page.locator(action("filtered")).tap();
    await resize(page, { width: 844, height: 390 });
    await page.locator("#launch").tap({ trial: true });
    await resize(page, cover);
    await page.locator("#launch").tap();
    await page.locator(".illustration img").evaluate((img) => img.decode());
    const prompt = await page.locator(".prompt").innerText();
    const choice = page.locator('[data-act="choice"][data-value="3"]');
    await choice.tap();
    await choice.focus();
    for (const size of [unfolded, tablet, { width: 768, height: 1024 }, phone, cover]) {
      await resize(page, size);
      assert.equal(await page.locator(".prompt").innerText(), prompt);
      assert.equal(await choice.getAttribute("aria-pressed"), "true");
      assert.ok(await choice.evaluate((button) => button === document.activeElement), "lost answer focus");
      assert.ok(
        await choice.evaluate((button) => {
          const rect = button.getBoundingClientRect();
          const nav = document.querySelector("#navigation");
          const bottom =
            getComputedStyle(nav).position === "fixed" ? nav.getBoundingClientRect().top : innerHeight;
          return rect.top >= -1 && rect.bottom <= bottom + 1;
        }),
        "focused answer got hidden at " + size.width,
      );
      assert.ok(await page.locator(action("confirm")).isEnabled());
    }
    const background = (el) => getComputedStyle(el).backgroundColor;
    const selected = await choice.evaluate(background);
    await page.locator(action("confirm")).tap();
    const answer = page.locator(".choice.correct");
    assert.notEqual(await answer.evaluate(background), selected, "ungraded selection looked correct");
    assert.equal(await answer.locator("svg").count(), 1);
    await page.locator(action("both")).tap();
    for (const size of [cover, unfolded, tablet]) {
      await resize(page, size);
      assert.equal(await page.locator(".choice small").count(), 3);
      await page.locator(action("next")).tap({ trial: true });
    }
    await page.addStyleTag({ content: "html { font-size: 200% !important }" });
    await resize(page, cover);
    await page.locator(action("next")).tap();
  });
}

// Playwright's WebKit port does not expose a segmented-screen emulator.
if (process.env.BROWSER !== "webkit") {
  test("two 540px displays leave room for the hinge", async (t) => {
    const page = await browser.newPage({ hasTouch: true });
    t.after(() => page.context().close());
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setDeviceMetricsOverride", {
      width: 1114,
      height: 815,
      deviceScaleFactor: 1,
      mobile: true,
      displayFeature: { orientation: "vertical", offset: 540, maskLength: 34 },
    });
    await page.goto("http://127.0.0.1:" + server.address().port + "/");
    await page.locator(action("quick")).waitFor();
    assert.ok(await page.evaluate(() => matchMedia("(horizontal-viewport-segments: 2)").matches));
    const clear = async () => {
      const conflicts = await page
        .locator("a,button,select,input,h1,h2,video,img,.daily,.nav-symbol,dialog[open]")
        .evaluateAll((nodes) =>
          nodes
            .filter((node) => {
              const r = node.getBoundingClientRect();
              return r.width > 0 && r.right > 540 && r.left < 574;
            })
            .map((el) => el.id || el.dataset.act || el.tagName),
        );
      assert.deepEqual(conflicts, []);
    };
    await clear();
    await page.locator(".practice-actions " + action("setup")).tap();
    await clear();
    await page.keyboard.press("Escape");
    for (const [target, ready] of [
      ["bank", "#query"],
      ["test", "#exam-lang"],
      ["review", action("last")],
    ]) {
      await page.locator('nav a[href="#' + target + '"]').tap();
      await page.locator(ready).waitFor();
      await clear();
    }
    await page.locator('footer a[href="#install"]').tap();
    await page.locator(".install-guide").waitFor();
    await clear();
  });
}
