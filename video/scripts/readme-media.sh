#!/usr/bin/env bash
# Render the README animations (src/readme/readme.ts) to animated WebP in
# docs/assets/screens. Re-run after re-recording the clips they cut from.
set -euo pipefail
cd "$(dirname "$0")/.."
out=../docs/assets/screens
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$out"
# composition id : file name : fps : quality (keep in step with readmeItems).
# Low quality settings show up as blocky noise on the blurred graph behind
# the panels, so quality stays high and the graph clip is kept short instead.
for spec in ReadmeGraph:00-argument-graph:24:86 ReadmeDraft:01-ai-draft:24:84 ReadmeDuplicate:02-duplicate-gate:24:84; do
  IFS=: read -r id file fps q <<<"$spec"
  npx remotion render "$id" "$tmp/$file.mp4" --codec=h264 --crf=10 --log=error
  mkdir -p "$tmp/$file"
  ffmpeg -v error -y -i "$tmp/$file.mp4" -vf "fps=$fps" "$tmp/$file/%04d.png"
  uv run -q --with pillow scripts/encode-webp.py "$tmp/$file" "$out/$file.webp" "$fps" "$q"
  echo "wrote $out/$file.webp ($(du -k "$out/$file.webp" | cut -f1) KB)"
done
