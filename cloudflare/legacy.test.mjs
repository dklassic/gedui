import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import legacy from "./legacy.mjs";

const old = "https://getui.chosenconcept.workers.dev";
const current = "https://gedui.chosenconcept.workers.dev";

test("the default release updates GEDUI and leaves the recovery Worker separate", async () => {
  const config = JSON.parse(await readFile("wrangler.jsonc", "utf8"));
  const recovery = JSON.parse(await readFile("cloudflare/legacy.jsonc", "utf8"));
  assert.equal(config.name, "gedui");
  assert.equal(recovery.name, "getui");
  assert.equal(config.workers_dev, true);
  assert.deepEqual(recovery.r2_buckets, config.r2_buckets);
});

test("legacy visits keep query parameters and always land on GEDUI", async () => {
  for (const path of ["/", "/index.html"]) {
    const request = new Request(old + path + "?from=bookmark", { headers: { "Sec-Fetch-Mode": "navigate" } });
    const res = await legacy.fetch(request, {});
    assert.equal(res.status, 307);
    assert.equal(res.headers.get("Location"), current + "/?from=bookmark");
    assert.equal(res.headers.get("Cache-Control"), "no-store");
  }
  const res = await legacy.fetch(new Request(old, { method: "HEAD" }), {});
  assert.equal(res.headers.get("Location"), current + "/");
});

test("the old app can still export data, install its cache and read clips", async () => {
  const env = {
    ASSETS: { fetch: () => new Response("original") },
    CLIPS: { head: () => ({ size: 10, httpEtag: '"clip"' }) },
  };
  for (const request of [
    new Request(old + "/?legacy=1", { headers: { "Sec-Fetch-Mode": "navigate" } }),
    new Request(old, { headers: { "Sec-Fetch-Mode": "cors" } }),
    new Request(old + "/sw.js"),
  ]) {
    const res = await legacy.fetch(request, env);
    assert.equal(await res.text(), "original");
  }
  const clip = new Request(old + "/media/" + "a".repeat(64) + ".mp4", { method: "HEAD" });
  assert.equal((await legacy.fetch(clip, env)).headers.get("Content-Type"), "video/mp4");
});
