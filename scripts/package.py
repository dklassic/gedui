"""Bind each installed service worker to a complete, hash-verified site."""
import hashlib
import json
import shutil
import sys
from pathlib import Path

site = Path(sys.argv[1])
worker = site / "sw.js"


def prepare_video_packs():
    """Publish media separately from the small, auto-installed application."""
    registry = Path("data/video-files.json")
    video_dir = Path(".cache/videos")
    subset = {}
    if registry.exists():
        refs = json.loads((site / "data/bank.json").read_bytes())["videos"]
        expected = {r["clip"]: r["licence"] for r in refs}
        records = json.loads(registry.read_bytes())
        if len(records) != len(refs) or {r["clip"]: r["licence"] for r in records} != expected:
            raise ValueError("Clip inventory disagrees with the official question tables")
        for row in records:
            clip = row["clip"]
            if not clip.isdigit():
                raise ValueError("Invalid clip ID")
            source = video_dir / f"{clip}.mp4"
            if not source.exists():
                continue
            with source.open("rb") as f:
                digest = hashlib.file_digest(f, "sha256").hexdigest()
            if digest != row["sha256"] or source.stat().st_size != row["bytes"]:
                raise ValueError(f"Damaged or changed clip {clip}")
            path = f"media/{digest}.mp4"
            (site / "media").mkdir(exist_ok=True)
            if not (site / path).exists():
                shutil.copyfile(source, site / path)
            subset[clip] = dict(path=path, bytes=row["bytes"], sha256=digest)
    if len(subset) != 136:
        message = f"Only {len(subset)}/136 local clips. Use npm run videos before packaging full exams."
        if "--require-media" in sys.argv:
            raise SystemExit(message)
        print(message)
    distinct = {v["path"]: v["bytes"] for v in subset.values()}
    print(f"Offline video packs · {len(subset)} IDs · {len(distinct)} files · {sum(distinct.values())/2**20:.1f} MiB")
    (site / "data/media.json").write_text(json.dumps(subset, sort_keys=True, separators=(",", ":")))


prepare_video_packs()
assets = {
    p.relative_to(site).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
    for p in sorted(site.rglob("*")) if p.is_file() and p != worker and p.parent != site / "media"
}
manifest = json.dumps(assets, sort_keys=True, separators=(",", ":"))
version = hashlib.sha256(manifest.encode() + worker.read_bytes()).hexdigest()[:20]
worker.write_text(worker.read_text().replace("__ASSETS__", manifest).replace("__CACHE_VERSION__", version))
print(f"Web release {version} · {len(assets)} offline assets")
