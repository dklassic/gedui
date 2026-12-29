import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import vm from "node:vm";

const scope = "https://example.test/study/";
globalThis.document = { baseURI: scope };
const { download, prepare, release } = await import("../crates/exam-web/static/media.js");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const clip = { path: "one", bytes: 3, sha256: hash("abc") };

// Force a failure between the start and commit of a Cache.put, which cannot be aborted.
function pendingWrite() {
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const order = [];
  const cache = {
    keys: async () => [],
    async put() {
      started.resolve();
      await finish.promise;
      order.push("write");
    },
  };
  return { cache, started: started.promise, finish: finish.resolve, order };
}

test("failed video pack stops sibling downloads and waits for outstanding writes before retry", async (t) => {
  const { cache, started, finish, order } = pendingWrite();
  globalThis.caches = { open: async () => cache };
  const progress = [];
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, { signal }) => {
    requests.push(signal);
    if (url === scope + "one") return new Response("abc");
    await started;
    return new Response(null, { status: 404 });
  });
  const files = ["one", "two", "three", "four"].map((path) => ({ ...clip, path }));
  const result = download(files, new AbortController().signal, (n) => progress.push(n));
  const rejection = assert.rejects(result, { kind: "missing" }).then(() => order.push("failed"));
  await started;
  await setImmediate();
  finish();
  await rejection;
  assert.deepEqual(order, ["write", "failed"]);
  assert.deepEqual(progress, [0]);
  assert.equal(requests.length, 3);
  assert.ok(requests.every((s) => s.aborted));
});

test("cancelling during verification discards the pending clip", async (t) => {
  const ctl = new AbortController();
  const cache = { keys: async () => [], put: t.mock.fn() };
  globalThis.caches = { open: async () => cache };
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    async arrayBuffer() {
      ctl.abort();
      return new TextEncoder().encode("abc").buffer;
    },
  }));
  await assert.rejects(download([clip], ctl.signal, () => {}), { name: "AbortError" });
  assert.equal(cache.put.mock.callCount(), 0);
});

test("cancelling a video probe frees the player without advancing preparation", async (t) => {
  const ctl = new AbortController();
  globalThis.caches = { open: async () => ({ match: async () => new Response("abc") }) };
  const player = {
    videoWidth: 640,
    duration: 5,
    load() {
      if (!this.src) return;
      ctl.abort();
      queueMicrotask(() => this.onloadeddata?.());
    },
    removeAttribute(name) {
      delete this[name];
    },
  };
  document.createElement = () => player;
  const progress = t.mock.fn();
  await assert.rejects(prepare([{ id: "VC0001", media: clip }], "en", ctl.signal, progress), {
    name: "AbortError",
  });
  assert.equal(player.src, undefined);
  assert.equal(progress.mock.callCount(), 0);
});

test("a damaged illustration pin blocks resume but can be replaced by a fresh paper", async (t) => {
  const questions = [{ id: "C0001", rev: "1", en: { image: "sign.png" } }];
  const pin = scope + "pin/C0001/1/en";
  const saved = new Map([[pin, new Response("broken")]]);
  globalThis.caches = {
    open: async () => ({
      match: async (path) => saved.get(path)?.clone(),
      delete: async (path) => saved.delete(path),
      put: async (path, response) => saved.set(path, response),
    }),
  };
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("image"));
  let damaged = true;
  globalThis.Image = class {
    async decode() {
      if (damaged) throw Error("Cannot decode");
    }
  };
  const start = (resume) => prepare(questions, "en", new AbortController().signal, () => {}, resume);
  await assert.rejects(start(true), { kind: "image" });
  assert.equal(saved.has(pin), false);
  await assert.rejects(start(true), { kind: "image" });
  assert.equal(fetch.mock.callCount(), 0);
  damaged = false;
  release(await start(false));
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(await saved.get(pin).text(), "image");
});

test("a failed service worker install drains its writes before discarding only its own release", async () => {
  const { cache, started, finish, order } = pendingWrite();
  const source = await readFile("crates/exam-web/static/sw.js", "utf8");
  const events = {};
  const requests = [];
  vm.runInNewContext(source.replace("__CACHE_VERSION__", "new"), {
    __ASSETS__: { "app.js": hash("abc"), "index.html": hash("abc") },
    self: { registration: { scope }, addEventListener: (name, action) => (events[name] = action) },
    URL,
    crypto,
    AbortController,
    caches: { open: async () => cache, delete: async (key) => order.push("delete " + key) },
    async fetch(url, options) {
      requests.push(options.signal);
      if (url === scope) return new Response("abc");
      await started;
      return new Response(null, { status: 503 });
    },
  });
  const result = events.install({ waitUntil: (task) => task });
  const rejection = assert.rejects(result, /Unavailable asset app.js/);
  await started;
  await setImmediate();
  finish();
  await rejection;
  assert.deepEqual(order, ["write", "delete taiwan-drive-" + scope + "-new"]);
  assert.ok(requests.every((s) => s.aborted));
});
