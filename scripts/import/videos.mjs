// Download public THB shares via their ordinary Download button. The ignored
// cache holds unchanged originals. See docs/video-import.md for provenance.
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
process.chdir(fileURLToPath(new URL("../../", import.meta.url)));
const cache = ".cache/videos";
const manifest = "data/video-files.json";
const args = process.argv.slice(2);
if (
  args.some((arg) => !["--fetch", "--check", "--write", "--browsers"].includes(arg)) ||
  (args.includes("--write") && args.includes("--check"))
) {
  throw Error("Usage: node scripts/import/videos.mjs [--fetch] [--check | --write] [--browsers]");
}
const fetchClips = args.includes("--fetch");
const writeManifest = args.includes("--write");
const refs = JSON.parse(await readFile("data/video-references.json", "utf8"));
const prior = await readFile(manifest, "utf8")
  .then((text) => JSON.parse(text))
  .catch((e) => {
    if (e.code === "ENOENT" && writeManifest) return [];
    throw e;
  });
const accepted = new Map(prior.map((r) => [r.clip, r]));

if (refs.length !== 136 || new Set(refs.map((r) => r.clip)).size !== 136) throw Error("Inventory changed");
for (const [i, r] of refs.entries()) {
  const expected = i < 10 ? String(202601 + i) : String(4142 + i - 10);
  if (
    r.clip !== expected ||
    r.licence !== (i < 10 ? "car" : "moto") ||
    !r.url.startsWith("https://space2.thb.gov.tw/d/s/")
  ) {
    throw Error("Unrecognized public link or clip ID " + r.clip);
  }
  const row = accepted.get(r.clip);
  if (
    (!row && !writeManifest) ||
    (row && (row.licence !== r.licence || !/^[a-f0-9]{64}$/.test(row.sha256)))
  ) {
    throw Error("Invalid or missing reviewed record " + r.clip);
  }
}
for (const tool of ["ffprobe", "ffmpeg"]) await run(tool, ["-version"]);
let browserPromise;
async function download(ref, dest) {
  browserPromise ??= import("playwright").then(({ chromium }) => chromium.launch());
  const browser = await browserPromise;
  // Each share sets a different, long site-wide cookie. Combining unrelated
  // shares into one request can exceed the server's HTTP header size limit.
  const page = await browser.newPage({ locale: "en-US", acceptDownloads: true });
  try {
    const response = await page.goto(ref.url, { waitUntil: "domcontentloaded", timeout: 35000 });
    if (!response?.ok()) throw Error("Share unavailable (" + response?.status() + ")");
    const downloadButton = page.getByRole("button", { name: "Download", exact: true });
    await downloadButton.waitFor({ timeout: 15000 });
    // The public preview often opens automatically over the file page.
    const viewer = page.frameLocator("iframe.syno-uv-main");
    const close = viewer.locator("button.tbar-btn").first();
    await close.waitFor({ timeout: 6000 }).catch(() => {});
    if (await close.isVisible()) {
      if (!/close/i.test(await close.evaluate((el) => el.outerHTML)))
        throw Error("Unrecognized viewer controls");
      await close.click({ timeout: 6000 });
    }
    const [file] = await Promise.all([
      page.waitForEvent("download", { timeout: 20000 }),
      downloadButton.click({ timeout: 10000 }),
    ]);
    if (file.suggestedFilename().replaceAll(" ", "") !== ref.clip + ".mp4")
      throw Error("Unexpected filename: " + file.suggestedFilename());
    await file.saveAs(dest);
  } finally {
    await page.close();
  }
}

async function digest(file) {
  const hash = createHash("sha256");
  for await (const buf of createReadStream(file)) hash.update(buf);
  return hash.digest("hex");
}

const displayWidths = new Map();
async function inspect(ref, file, sha256) {
  const { stdout } = await run("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "stream=codec_name,codec_type,width,height,pix_fmt,sample_aspect_ratio:format=duration,size,format_name",
    "-of",
    "json",
    file,
  ]);
  const { streams, format } = JSON.parse(stdout);
  const v = streams.find((s) => s.codec_type === "video"),
    a = streams.find((s) => s.codec_type === "audio");
  if (
    !v ||
    v.codec_name !== "h264" ||
    v.pix_fmt !== "yuv420p" ||
    !format.format_name.includes("mp4") ||
    !(Number(format.duration) > 0) ||
    (a && a.codec_name !== "aac")
  )
    throw Error("Unexpected media: " + stdout);
  // Browser videoWidth reports display pixels. The 640x480 files numbered
  // 4243–4250 use 4:3 non-square pixels and display at approximately 853x480.
  const [num, den] = (v.sample_aspect_ratio || "1:1").split(":").map(Number);
  displayWidths.set(ref.clip, den && num ? Math.round((v.width * num) / den) : v.width);
  // Decode every frame and audio packet. Inspecting only the container misses
  // truncated streams and a browser may fail only after the test starts.
  await run("ffmpeg", ["-nostdin", "-v", "error", "-xerror", "-threads", "2", "-i", file, "-f", "null", "-"]);
  return {
    clip: ref.clip,
    licence: ref.licence,
    sha256,
    bytes: Number(format.size),
    duration: Number(format.duration),
    width: v.width,
    height: v.height,
    video: v.codec_name,
    audio: a?.codec_name || null,
  };
}

async function check(ref) {
  const file = cache + "/" + ref.clip + ".mp4";
  const temp = file + "." + process.pid + ".part";
  const expected = accepted.get(ref.clip);
  let sha256 = await digest(file).catch((e) => {
    if (e.code !== "ENOENT") throw e;
    return null;
  });
  if (sha256 && (!expected || sha256 === expected.sha256)) return inspect(ref, file, sha256);
  if (!fetchClips) throw Error("Missing or corrupt local file. Use --fetch.");
  try {
    await download(ref, temp);
    sha256 = await digest(temp);
    if (expected && expected.sha256 !== sha256)
      throw Error("Digest mismatch. Review the new source edition.");
    const row = await inspect(ref, temp, sha256);
    await rename(temp, file);
    return row;
  } finally {
    await rm(temp, { force: true });
  }
}

const rows = new Map();
const failures = [];
const queue = [...refs];
async function worker() {
  while (queue.length) {
    const ref = queue.shift();
    try {
      const row = await check(ref);
      rows.set(ref.clip, row);
      if (rows.size % 10 === 0) console.log(rows.size, "of", refs.length);
    } catch (error) {
      console.error(ref.clip, error.message.slice(0, 450));
      failures.push(ref.clip);
    }
  }
}

await mkdir(cache, { recursive: true });
try {
  await Promise.all(Array.from({ length: 3 }, worker));
} finally {
  await (await browserPromise?.catch(() => null))?.close();
}
if (failures.length) throw Error("Videos not accepted: " + failures.join(", "));
const ordered = refs.map((r) => rows.get(r.clip));
const serialized = JSON.stringify(ordered, null, 2) + "\n";
if (writeManifest) {
  const temp = manifest + "." + process.pid + ".part";
  await writeFile(temp, serialized);
  await rename(temp, manifest);
} else if (serialized !== JSON.stringify(prior, null, 2) + "\n") throw Error("Metadata changed");
console.log(
  "Verified",
  ordered.length,
  "clips,",
  ordered.reduce((s, r) => s + r.bytes, 0),
  "bytes",
);

// Serve the verified cache over loopback while testing the same Blob playback
// path as the PWA. Route interception can also intercept WebKit's blob URLs.
if (args.includes("--browsers")) {
  const { chromium, webkit } = await import("playwright");
  const { createServer } = await import("node:http");
  const server = createServer((req, res) => {
    if (req.url === "/") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<!doctype html><body></body>");
      return;
    }
    const row = ordered.find((row) => req.url === "/" + row.clip + ".mp4");
    if (!row) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": "video/mp4", "content-length": row.bytes });
    createReadStream(cache + "/" + row.clip + ".mp4")
      .on("error", () => res.destroy())
      .pipe(res);
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  try {
    for (const engine of [chromium, webkit]) {
      const browser = await engine.launch();
      try {
        const page = await browser.newPage();
        await page.goto("http://127.0.0.1:" + server.address().port + "/");
        for (const row of ordered) {
          const ok = await page.evaluate(
            async ({ clip, width, height, duration }) => {
              const video = document.createElement("video");
              video.muted = true;
              video.playsInline = true;
              document.body.append(video);
              const url = URL.createObjectURL(await (await fetch("/" + clip + ".mp4")).blob());
              video.src = url;
              let timer;
              const timeout = new Promise((_, reject) => {
                timer = setTimeout(() => reject(Error(clip + " playback timeout")), 10000);
              });
              try {
                await Promise.race([video.play(), timeout]);
                const seeked = new Promise((resolve, reject) => {
                  video.onseeked = resolve;
                  video.onerror = () => reject(Error(clip + " failed to decode"));
                });
                video.currentTime = video.duration - 0.25;
                await Promise.race([seeked, timeout]);
                return (
                  Math.abs(video.videoWidth - width) <= 1 &&
                  video.videoHeight === height &&
                  Math.abs(video.duration - duration) < 0.5
                );
              } catch (error) {
                throw Error(clip + ": " + error.message);
              } finally {
                clearTimeout(timer);
                video.pause();
                video.removeAttribute("src");
                video.load();
                video.remove();
                URL.revokeObjectURL(url);
              }
            },
            { ...row, width: displayWidths.get(row.clip) },
          );
          if (!ok) throw Error(engine.name() + " reported unexpected dimensions or duration for " + row.clip);
        }
        console.log(engine.name(), "played and sought through", ordered.length, "clips");
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.close();
  }
}
