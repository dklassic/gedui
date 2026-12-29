import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkRelease, checkLive, deployedOrigin } from "./deploy.mjs";

const site = "https://gedui.example.workers.dev";

test("deployment uses the final Workers URL from Wrangler's output", () => {
  const log = [
    { type: "deploy", targets: ["https://old.example.workers.dev"] },
    { type: "deploy", targets: ["unrelated", site + "/"] },
    { type: "other" },
  ]
    .map((row) => JSON.stringify(row))
    .join("\n");
  assert.equal(deployedOrigin(log), site);
  assert.throws(
    () => deployedOrigin('{"type":"deploy","targets":["https://workers.dev.example"]}'),
    /origin/,
  );
});

test("static release rejects MP4s and missing exam packs before deployment", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "gedui-site-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "target/cloudflare-site");
  for (const folder of ["pkg", "data"]) await mkdir(join(dir, folder), { recursive: true });
  const rows = Array.from({ length: 136 }, (_, i) => ({ clip: String(i), bytes: 3, sha256: "f".repeat(64) }));
  await mkdir(join(root, "data"));
  await writeFile(join(root, "data/video-files.json"), JSON.stringify(rows));
  for (const name of ["index.html", "sw.js", "pkg/exam_web_bg.wasm", "data/media.json"])
    await writeFile(join(dir, name), "{}");
  await assert.rejects(checkRelease(root), /Incomplete media index/);
  const entries = rows.map(({ clip, sha256, bytes }) => [
    clip,
    { bytes, sha256, path: "media/" + sha256 + ".mp4" },
  ]);
  await writeFile(join(dir, "data/media.json"), JSON.stringify(Object.fromEntries(entries)));
  assert.equal((await checkRelease(root)).size, 4);
  await writeFile(join(dir, "data/stray.mp4"), "bad");
  await assert.rejects(checkRelease(root), /Unexpected videos/);
});

test("live checks require canonical HTML, byte-identical assets and the Wasm MIME type", async (t) => {
  const assets = new Map([
    ["index.html", Buffer.from("homepage")],
    ["pkg/app.wasm", Buffer.from("wasm")],
  ]);
  let html = "homepage",
    type = "application/wasm";
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.redirect, "error");
    assert.equal(url.origin, site);
    if (url.pathname === "/") return new Response(html);
    assert.equal(url.pathname, "/pkg/app.wasm");
    return new Response("wasm", { headers: { "content-type": type } });
  });
  await checkLive(site, assets);
  type = "text/html";
  await assert.rejects(checkLive(site, assets), /Wasm content type/);
  html = "old page";
  await assert.rejects(checkLive(site, assets), /differs from release/);
});
