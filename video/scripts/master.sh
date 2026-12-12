#!/usr/bin/env bash
# Loudness-master the rendered film for YouTube (-16 LUFS, -1.5 dBTP), two-pass
# loudnorm, video stream copied untouched.
set -euo pipefail
in="${1:-out/argora-demo.mp4}"
out="${2:-out/argora-demo-master.mp4}"
stats=$(ffmpeg -hide_banner -nostats -i "$in" -af loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
get() { echo "$stats" | sed -n "s/.*\"$1\" : \"\(.*\)\".*/\1/p"; }
ffmpeg -hide_banner -v error -y -i "$in" -c:v copy \
  -af "loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=$(get input_i):measured_TP=$(get input_tp):measured_LRA=$(get input_lra):measured_thresh=$(get input_thresh):offset=$(get target_offset):linear=true,aresample=48000" \
  -c:a aac -b:a 320k -movflags +faststart "$out"
echo "wrote $out"
