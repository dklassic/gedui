import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { checkMediaIndex, clipFiles } from "./clips.mjs";
import { verifyClips } from "./verify-clips.mjs";

const files = ["index.html", "sw.js", "data/media.json", "pkg/exam_web_bg.wasm"];

export async function checkRelease(root = ".") {
  const dir = join(root, "target/cloudflare-site");
  const names = await readdir(dir, { recursive: true });
  if (names.some((name) => name === "media" || name.endsWith(".mp4")))
    throw Error("Unexpected videos in the static site. Rebuild with npm run build:cloudflare");
  const assets = new Map();
  for (const file of files) assets.set(file, await readFile(join(dir, file)));
  checkMediaIndex(await clipFiles(root), JSON.parse(assets.get("data/media.json")));
  return assets;
}

export function deployedOrigin(log) {
  const record = log
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .findLast((row) => row.type === "deploy");
  const url = record?.targets?.find((target) => /^https:\/\/[a-z0-9.-]+\.workers\.dev\/?$/.test(target));
  if (!url) throw Error("Wrangler did not report a workers.dev origin. Check the deployment in Cloudflare.");
  return new URL(url).origin;
}

export async function checkLive(site, assets) {
  for (const [file, expected] of assets) {
    // Request the canonical home page directly, as the offline installer does.
    const url = new URL(file === "index.html" ? "/" : "/" + file, site);
    const res = await fetch(url, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (file.endsWith(".wasm") && !res.headers.get("content-type")?.startsWith("application/wasm"))
      throw Error("Wrong Wasm content type at " + url);
    if (res.status !== 200 || !expected.equals(Buffer.from(await res.arrayBuffer())))
      throw Error("Live asset differs from release: " + url);
  }
}

async function deploy(args) {
  if (args.length && (args.length !== 1 || args[0] !== "--verify-clips"))
    throw Error("Usage: npm run deploy [-- --verify-clips]");
  const assets = await checkRelease();
  const temp = await mkdtemp("target/deploy-");
  const log = join(temp, "wrangler.ndjson");
  let site;
  try {
    execFileSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "deploy"], {
      stdio: "inherit",
      env: { ...process.env, WRANGLER_OUTPUT_FILE_PATH: log },
    });
    site = deployedOrigin(await readFile(log, "utf8"));
    if (process.env.GEDUI_ORIGIN && new URL(process.env.GEDUI_ORIGIN).origin !== site)
      throw Error("Wrangler deployed to " + site + ". Check the production account and GEDUI_ORIGIN.");
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
  // Different points of presence can serve the previous release briefly.
  for (let attempt = 1; ; attempt++) {
    try {
      await checkLive(site, assets);
      break;
    } catch (err) {
      if (attempt === 12) throw err;
      console.warn(err.message, "Retrying in 5s.");
      await wait(5000);
    }
  }
  if (args.includes("--verify-clips")) await verifyClips([site]);
  console.log("Verified GEDUI at", site);
  console.log("GEDUI_ORIGIN=" + site);
}

if (import.meta.main) await deploy(process.argv.slice(2));
