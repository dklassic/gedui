// These optional packages have a distinct lifecycle from the app shell.
// Cache immutable files, then use Blob URLs for offline range seeking on iOS.
const namespace = "td-hazard-v1-" + new URL("./", document.baseURI).href;
const url = (item) => new URL(item.path, document.baseURI).href;
const error = (kind) => Object.assign(new Error(kind), { kind });

export const sizeText = (bytes) => (bytes / 1048576).toFixed(1) + " MiB";

export async function inventory(files) {
  const cache = await caches.open(namespace);
  const keys = new Set((await cache.keys()).map((k) => k.url));
  const missing = files.filter((item) => !keys.has(url(item)));
  return {
    count: files.length - missing.length,
    missing,
    needed: missing.reduce((sum, f) => sum + f.bytes, 0),
  };
}

async function verified(response, item) {
  if (!response?.ok) throw error("missing");
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== item.bytes) throw error("corrupt");
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, "0")).join("");
  if (hex !== item.sha256) throw error("corrupt");
  return new Blob([bytes], { type: "video/mp4" });
}

export async function download(files, signal, progress) {
  const cache = await caches.open(namespace);
  const { missing, needed, count } = await inventory(files);
  const estimate = await navigator.storage?.estimate?.().catch(() => null);
  signal.throwIfAborted();
  if (estimate?.quota && estimate.quota - estimate.usage < needed) throw error("quota");
  let done = count;
  progress(done);
  const group = new AbortController();
  const cancel = () => group.abort(signal.reason);
  async function take() {
    while (missing.length && !group.signal.aborted) {
      const item = missing.shift(),
        path = url(item);
      const response = await fetch(path, { cache: "no-store", signal: group.signal });
      const blob = await verified(response, item);
      group.signal.throwIfAborted();
      await cache.put(path, new Response(blob, { headers: { "Content-Type": "video/mp4" } }));
      if (!group.signal.aborted) progress(++done);
    }
  }
  signal.throwIfAborted();
  signal.addEventListener("abort", cancel);
  const pending = [take(), take(), take()];
  try {
    await Promise.all(pending);
    signal.throwIfAborted();
  } catch (e) {
    // Stop sibling fetches and let any in-flight cache writes finish before a retry or removal.
    group.abort();
    await Promise.allSettled(pending);
    throw e;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

export async function remove(files) {
  const cache = await caches.open(namespace);
  await Promise.all(files.map((f) => cache.delete(url(f))));
}

export async function loadClip(item) {
  const cache = await caches.open(namespace);
  const path = url(item);
  try {
    return await verified(await cache.match(path), item);
  } catch (e) {
    if (e.kind === "corrupt") await cache.delete(path);
    throw e;
  }
}

async function probe(blob, signal) {
  signal.throwIfAborted();
  const player = document.createElement("video");
  const link = URL.createObjectURL(blob);
  player.muted = true;
  player.playsInline = true;
  player.preload = "auto";
  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => finish(false), 15000);
      const cancel = () => finish(false);
      const finish = (ok) => {
        clearTimeout(timeout);
        signal.removeEventListener("abort", cancel);
        ok ? resolve() : reject(signal.aborted ? signal.reason : error("decode"));
      };
      signal.addEventListener("abort", cancel);
      player.onloadeddata = () =>
        finish(player.videoWidth > 0 && player.duration > 0 && Number.isFinite(player.duration));
      player.onerror = () => finish(false);
      player.src = link;
      player.load();
    });
  } finally {
    player.onerror = player.onloadeddata = null;
    player.removeAttribute("src");
    player.load();
    URL.revokeObjectURL(link);
  }
}

// Retain exactly the selected paper's live URLs. Never fall back to streaming
// once the clock has started. Pin the actual image bytes across a shell update.
export async function prepare(questions, language, signal, progress, resume = false) {
  const media = new Map();
  const cache = await caches.open(namespace);
  const candidates = questions.filter((q) => q.media || q.image || q[language].image);
  let done = 0;
  try {
    for (const q of candidates) {
      signal.throwIfAborted();
      let blob;
      if (q.media) {
        blob = await loadClip(q.media);
        await probe(blob, signal);
      } else {
        const path = q[language].image || q.image;
        const pin = new URL(`./pin/${q.id}/${q.rev}/${language}`, document.baseURI).href;
        const saved = await cache.match(pin);
        const src = saved || (!resume && (await fetch("./data/" + path, { signal })));
        const preview = new Image();
        try {
          if (!src?.ok) throw error("image");
          blob = await src.blob();
          preview.src = URL.createObjectURL(blob);
          await preview.decode();
        } catch {
          // A damaged pin must not poison future papers. Resume still requires the original bytes.
          if (saved) await cache.delete(pin);
          signal.throwIfAborted();
          throw error("image");
        } finally {
          if (preview.src) URL.revokeObjectURL(preview.src);
        }
        signal.throwIfAborted();
        if (!saved) await cache.put(pin, new Response(blob));
      }
      signal.throwIfAborted();
      media.set(q.id, URL.createObjectURL(blob));
      progress(++done, candidates.length);
    }
    signal.throwIfAborted();
    return media;
  } catch (e) {
    release(media);
    throw e;
  }
}

export function release(media) {
  for (const src of media.values()) URL.revokeObjectURL(src);
  media.clear();
}
