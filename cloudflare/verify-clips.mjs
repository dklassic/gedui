import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { checkBytes, clipCount, clipFiles } from "./clips.mjs";

// Keep verified cache entries on reruns and never replace an unrelated file.
async function seedClip(path, data) {
  try {
    await writeFile(path, data, { flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (!(await readFile(path)).equals(data)) throw Error("Conflicting cached clip: " + path);
  }
}

export async function verifyClips(args, root = ".") {
  const [origin, flag] = args;
  if (!origin || args.length > 2 || ![undefined, "--seed", "--media"].includes(flag))
    throw Error("Usage: node cloudflare/verify-clips.mjs <origin> [--seed | --media]");
  const site = new URL(origin);
  if (!["http:", "https:"].includes(site.protocol) || site.href !== site.origin + "/")
    throw Error("Provide an HTTP(S) origin without credentials, paths or query parameters");
  const files = await clipFiles(root);
  const cache = join(root, flag === "--media" ? "dist/media" : ".cache/videos");
  if (flag) await mkdir(cache, { recursive: true });
  for (const file of files) {
    const path = "/media/" + file.key;
    const res = await fetch(new URL(path, site), { redirect: "error", signal: AbortSignal.timeout(60000) });
    const type = res.headers.get("content-type");
    if (res.status !== 200 || !/^video\/mp4(?:;|$)/i.test(type))
      throw Error(path + " returned " + res.status + " " + type);
    const data = Buffer.from(await res.arrayBuffer());
    checkBytes(file, data);
    if (flag === "--media") {
      await seedClip(join(cache, file.key), data);
    } else if (flag === "--seed") {
      for (const id of file.ids) await seedClip(join(cache, id + ".mp4"), data);
    }
  }
  console.log("Verified", files.length, "files for", clipCount, "video IDs");
}

if (import.meta.main) await verifyClips(process.argv.slice(2));
