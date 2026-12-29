import assert from "node:assert/strict";
import test from "node:test";
import worker from "./media.mjs";

const digest = "0123456789abcdef".repeat(4);
const key = digest + ".mp4";
const path = "/media/" + key;
const request = (url, method = "GET") => new Request("https://example.test" + url, { method });
const bytes = new Uint8Array([0, 0, 0, 32, 102, 116, 121, 112, 255]);
const metadata = { size: bytes.length, httpEtag: '"r2-etag"' };

function checkHeaders(response) {
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "video/mp4");
  assert.equal(response.headers.get("Content-Length"), String(bytes.length));
  assert.equal(response.headers.get("ETag"), metadata.httpEtag);
  assert.equal(response.headers.get("Cache-Control"), "public, max-age=86400, immutable");
}

test("GET streams the unmodified R2 object under its digest key", async () => {
  const body = new Blob([bytes]).stream();
  const CLIPS = {
    async get(name) {
      assert.equal(name, key);
      return { ...metadata, body };
    },
  };
  const response = await worker.fetch(request(path), { CLIPS });
  checkHeaders(response);
  assert.equal(response.body, body);
  assert.deepEqual(await response.bytes(), bytes);
});

test("HEAD returns the same metadata without fetching video bytes", async () => {
  const CLIPS = {
    async head(name) {
      assert.equal(name, key);
      return metadata;
    },
  };
  const response = await worker.fetch(request(path, "HEAD"), { CLIPS });
  checkHeaders(response);
  assert.equal(response.body, null);
});

test("missing objects return 404 without an immutable cache policy", async () => {
  const missing = async () => null;
  for (const method of ["GET", "HEAD"]) {
    const response = await worker.fetch(request(path, method), { CLIPS: { get: missing, head: missing } });
    assert.equal(response.status, 404);
    assert.equal(response.body, null);
    assert.equal(response.headers.has("Cache-Control"), false);
  }
});

test("only exact digest paths reach R2", async () => {
  for (const invalid of [
    "/media/",
    "/other/" + key,
    "/media/sub/" + key,
    "/media/" + key.slice(1),
    "/media/0" + key,
    "/media/g" + key.slice(1),
    "/media/" + digest + ".json",
    path + "/",
    path + "%2Fextra.mp4",
  ]) {
    const response = await worker.fetch(request(invalid), {});
    assert.equal(response.status, 404, invalid);
  }
});

test("unsupported methods return the allowed methods without touching R2", async () => {
  for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) {
    const response = await worker.fetch(request(path, method), {});
    assert.equal(response.status, 405, method);
    assert.equal(response.headers.get("Allow"), "GET, HEAD");
  }
});
