import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const clipCount = 136;

export async function clipFiles(root) {
  const rows = JSON.parse(await readFile(join(root, "data/video-files.json"), "utf8"));
  const files = new Map();
  const ids = new Set();
  for (const { clip, sha256, bytes } of rows) {
    if (typeof clip !== "string" || !/^\d+$/.test(clip) || ids.has(clip))
      throw Error("Invalid or duplicate clip ID " + clip);
    if (
      typeof sha256 !== "string" ||
      !/^[a-f0-9]{64}$/.test(sha256) ||
      !Number.isSafeInteger(bytes) ||
      bytes <= 0
    )
      throw Error("Invalid video record " + clip);
    ids.add(clip);
    if (!files.has(sha256)) files.set(sha256, { sha256, bytes, ids: [], key: sha256 + ".mp4" });
    const file = files.get(sha256);
    if (file.bytes !== bytes) throw Error("Inconsistent video size " + clip);
    file.ids.push(clip);
  }
  if (ids.size !== clipCount) throw Error(`Incomplete video inventory: ${ids.size}/${clipCount} IDs`);
  return [...files.values()];
}

export function checkBytes(file, data) {
  if (data.length !== file.bytes || createHash("sha256").update(data).digest("hex") !== file.sha256)
    throw Error("Clip integrity failure " + file.key);
}

export function checkMediaIndex(files, media) {
  if (Object.keys(media).length !== clipCount)
    throw Error("Incomplete media index. Run npm run build:cloudflare");
  for (const file of files) {
    for (const id of file.ids) {
      const row = media[id];
      if (row?.path !== "media/" + file.key || row.bytes !== file.bytes || row.sha256 !== file.sha256)
        throw Error("Stale media index for clip " + id);
    }
  }
}
