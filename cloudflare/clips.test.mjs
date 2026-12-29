import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { uploadClips } from "./upload-clips.mjs";
import { verifyClips } from "./verify-clips.mjs";

const site = "https://gedui.example";
const payloads = ["clip A", "clip B"];
const hashes = payloads.map((data) => createHash("sha256").update(data).digest("hex"));
const keys = hashes.map((hash) => hash + ".mp4");

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "gedui-clips-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const rows = Array.from({ length: 136 }, (_, i) => ({
    clip: String(i + 1),
    sha256: hashes[i % 2],
    bytes: payloads[i % 2].length,
  }));
  await mkdir(join(root, "data"));
  await writeFile(join(root, "data/video-files.json"), JSON.stringify(rows));
  return { root, rows };
}

test("malformed or incomplete records fail before downloading", async (t) => {
  const { root, rows } = await fixture(t);
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected download"));
  const inventory = join(root, "data/video-files.json");
  for (const change of [{ clip: "../bad" }, { clip: "2" }, { sha256: "bad" }, { bytes: 99 }]) {
    await writeFile(inventory, JSON.stringify([{ ...rows[0], ...change }, ...rows.slice(1)]));
    await assert.rejects(verifyClips([site], root), /Invalid|Inconsistent/);
  }
  await writeFile(inventory, JSON.stringify(rows.slice(1)));
  await assert.rejects(verifyClips([site], root), /Incomplete/);
  assert.equal(fetch.mock.callCount(), 0);
});

test("verify fetches each digest once and seeds all IDs without replacing conflicting files", async (t) => {
  const { root } = await fixture(t);
  const requests = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.redirect, "error");
    const i = keys.indexOf(url.pathname.slice("/media/".length));
    return new Response(payloads[i], { headers: { "content-type": "video/mp4" } });
  });
  const path = join(root, ".cache/videos/135.mp4");
  await verifyClips([site], root);
  await assert.rejects(readFile(path), { code: "ENOENT" });
  await verifyClips([site, "--seed"], root);
  await verifyClips([site, "--seed"], root);
  assert.equal(requests.mock.callCount(), 6);
  assert.equal(await readFile(path, "utf8"), payloads[0]);
  assert.equal(await readFile(join(root, ".cache/videos/136.mp4"), "utf8"), payloads[1]);
  await verifyClips([site, "--media"], root);
  assert.equal(requests.mock.callCount(), 8);
  for (const [i, key] of keys.entries())
    assert.equal(await readFile(join(root, "dist/media", key), "utf8"), payloads[i]);
  await writeFile(path, "other");
  await assert.rejects(verifyClips([site, "--seed"], root), /Conflicting cached clip/);
  assert.equal(await readFile(path, "utf8"), "other");
});

test("a wrong digest or content type cannot seed the cache", async (t) => {
  const { root } = await fixture(t);
  let type = "text/html";
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("clip X", { headers: { "content-type": type } }),
  );
  await assert.rejects(verifyClips([site, "--seed"], root), /text\/html/);
  type = "video/mp4";
  await assert.rejects(verifyClips([site, "--seed"], root), /integrity/);
  await assert.rejects(readFile(join(root, ".cache/videos/1.mp4")), { code: "ENOENT" });
});

test("upload requires one explicit target and checks the whole release before invoking Wrangler", async (t) => {
  const { root, rows } = await fixture(t);
  for (const flags of [[], ["--remote", "--local"], ["--rem"]]) {
    await assert.rejects(uploadClips(flags, root), /Usage/);
  }
  for (const dir of ["node_modules/wrangler/bin", "dist/media", "dist/data"])
    await mkdir(join(root, dir), { recursive: true });
  // Capture the exact CLI arguments with a local stand-in. Never invoke the real Wrangler.
  await writeFile(
    join(root, "node_modules/wrangler/bin/wrangler.js"),
    'require("node:fs").appendFileSync("calls", JSON.stringify(process.argv.slice(2)) + "\\n");',
  );
  const calls = join(root, "calls");
  const config = { r2_buckets: [{ binding: "CLIPS", bucket_name: "test-clips" }] };
  await writeFile(join(root, "wrangler.jsonc"), JSON.stringify(config));
  const index = join(root, "dist/data/media.json");
  const media = Object.fromEntries(
    rows.map(({ clip, sha256, bytes }) => [clip, { sha256, bytes, path: "media/" + sha256 + ".mp4" }]),
  );
  await writeFile(index, "{}");
  await assert.rejects(uploadClips(["--local"], root), /Incomplete/);
  await writeFile(index, JSON.stringify(media));
  await writeFile(join(root, "dist/media", keys[0]), payloads[0]);
  await writeFile(join(root, "dist/media", keys[1]), "clip X");
  await assert.rejects(uploadClips(["--local"], root), /integrity/);
  await assert.rejects(readFile(calls), { code: "ENOENT" });
  await writeFile(join(root, "dist/media", keys[1]), payloads[1]);
  await writeFile(join(root, "dist/media/unrelated.mp4"), "unrelated");
  for (const target of ["--local", "--remote"]) await uploadClips([target], root);
  const actual = (await readFile(calls, "utf8"))
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.deepEqual(
    actual,
    ["--local", "--remote"].flatMap((target) =>
      keys.map((key) => [
        "r2",
        "object",
        "put",
        "test-clips/" + key,
        "--file",
        "dist/media/" + key,
        "--content-type",
        "video/mp4",
        target,
      ]),
    ),
  );
});
