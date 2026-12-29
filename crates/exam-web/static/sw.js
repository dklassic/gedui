// Install transactionally. Keep the previous worker until its clients close.
const assets = __ASSETS__;
const prefix = "taiwan-drive-" + self.registration.scope + "-";
const release = prefix + "__CACHE_VERSION__";
// Workers redirects /index.html to /. Cache a direct response for offline navigation.
const resolve = (name) => new URL(name === "index.html" ? "./" : name, self.registration.scope).href;
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(release);
      const entries = Object.entries(assets);
      const group = new AbortController();
      async function download() {
        while (entries.length && !group.signal.aborted) {
          const [file, expected] = entries.pop();
          const url = resolve(file);
          const response = await fetch(url, { cache: "no-store", signal: group.signal });
          if (!response.ok) throw Error("Unavailable asset " + file);
          const digest = await crypto.subtle.digest("SHA-256", await response.clone().arrayBuffer());
          const actual = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
          if (actual !== expected) throw Error("Edition changed during download " + file);
          group.signal.throwIfAborted();
          await cache.put(url, response);
        }
      }
      const pending = Array.from({ length: 6 }, download);
      try {
        await Promise.all(pending);
      } catch (error) {
        group.abort();
        await Promise.allSettled(pending);
        await caches.delete(release);
        throw error;
      }
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== release) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(self.registration.scope)) return;
  const file = req.mode === "navigate" ? "index.html" : req.url.slice(self.registration.scope.length);
  if (!Object.hasOwn(assets, file)) return;
  event.respondWith(
    caches
      .open(release)
      .then((cache) => cache.match(resolve(file)))
      .then((hit) => hit || fetch(req)),
  );
});
