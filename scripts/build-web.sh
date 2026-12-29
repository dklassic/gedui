#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
cloudflare=false
if [[ "${1:-}" == "--cloudflare" ]]; then
  cloudflare=true
  shift
  set -- --require-media "$@"
fi
cargo build --locked --release --target wasm32-unknown-unknown -p exam-web
work=$(mktemp -d target/preview.XXXXXXXX)
trap 'rm -rf "$work"' EXIT
site="$work/site"
mkdir -p "$site/pkg"
cp -R crates/exam-web/static/. "$site/"
wasm-bindgen --target web --no-typescript --out-dir "$site/pkg" target/wasm32-unknown-unknown/release/exam_web.wasm
cargo run --locked -q -p exam-data -- "$site/data"
python3 scripts/package.py "$site" "$@"
if [[ "$cloudflare" == true ]]; then
  # Preserve the index for both packs. Only the video files live in R2.
  mkdir "$work/assets"
  rsync -a --exclude '/media' "$site/" "$work/assets/"
  test -s "$work/assets/data/media.json"
  test ! -e "$work/assets/media"
  if [ -d target/cloudflare-site ]; then mv target/cloudflare-site "$work/previous-assets"; fi
  mv "$work/assets" target/cloudflare-site
fi
if [ -d dist ]; then mv dist "$work/previous"; fi
if ! mv "$site" dist; then
  if [ -d "$work/previous" ]; then mv "$work/previous" dist; fi
  exit 1
fi
