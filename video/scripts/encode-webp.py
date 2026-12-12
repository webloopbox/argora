#!/usr/bin/env python3
"""Encode a folder of PNG frames as an animated WebP for the README.

    uv run --with pillow scripts/encode-webp.py <frames-dir> <out.webp> <fps> <quality>

Pillow rather than ffmpeg's libwebp_anim because only Pillow exposes the
keyframe spacing. Between keyframes the WebP animation encoder updates only
the rectangles it considers changed, and on a nearly flat, blurred backdrop
under a moving camera it treats small differences as "unchanged": stale
pixels pile up into visible streaks. A keyframe every 8 frames clears them.
"""

import glob
import sys

from PIL import Image

src, out, fps, quality = sys.argv[1], sys.argv[2], float(sys.argv[3]), int(sys.argv[4])
files = sorted(glob.glob(f"{src}/*.png"))
if not files:
    sys.exit(f"no frames in {src}")
frames = [Image.open(f).convert("RGB") for f in files]
frames[0].save(
    out,
    save_all=True,
    append_images=frames[1:],
    duration=round(1000 / fps),
    loop=0,
    lossless=False,
    quality=quality,
    method=6,
    kmin=7,
    kmax=8,
    minimize_size=False,
    allow_mixed=False,
)
