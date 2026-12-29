import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { checkBytes, checkMediaIndex, clipFiles } from "./clips.mjs";

export async function uploadClips(args, root = ".") {
  const [target] = args;
  if (args.length !== 1 || !["--local", "--remote"].includes(target))
    throw Error("Usage: node cloudflare/upload-clips.mjs --local | --remote");

  const config = JSON.parse(await readFile(join(root, "wrangler.jsonc"), "utf8"));
  const bucket = config.r2_buckets?.find((binding) => binding.binding === "CLIPS")?.bucket_name;
  if (typeof bucket !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(bucket))
    throw Error("Missing or invalid CLIPS bucket");

  // Validate the entire release before the first write. Only the approved digests are uploaded.
  const files = await clipFiles(root);
  const media = JSON.parse(await readFile(join(root, "dist/data/media.json"), "utf8"));
  checkMediaIndex(files, media);
  for (const file of files) {
    checkBytes(file, await readFile(join(root, "dist/media", file.key)));
  }

  console.log("Uploading", files.length, "verified clips to", bucket, target);
  for (const file of files) {
    execFileSync(
      process.execPath,
      [
        "node_modules/wrangler/bin/wrangler.js",
        "r2",
        "object",
        "put",
        bucket + "/" + file.key,
        "--file",
        "dist/media/" + file.key,
        "--content-type",
        "video/mp4",
        target,
      ],
      { cwd: root, stdio: "inherit" },
    );
  }
}

if (import.meta.main) await uploadClips(process.argv.slice(2));
