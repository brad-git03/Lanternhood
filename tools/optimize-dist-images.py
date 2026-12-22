"""Batch-convert build-time images to WebP using Pillow with a content-hash cache.

Invoked by tools/vite-webp-assets.mjs during `vite build`.
Reads a JSON job list from the path passed as argv[1]:
  [{"in": "<tmp input path>", "out": "<cache .webp path>", "keep": "<cache .keep path>", "mode": "lossless"|"lossy", "quality": 85}]

For each job:
  - Encodes to WebP (lossless for pixel art / sprites, lossy q=85 for large painted backdrops/cards).
  - Writes `out` only if WebP is strictly smaller than the input bytes; otherwise writes an empty `keep` marker.
"""
from __future__ import annotations

import io
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image


def convert_one(job: dict) -> tuple[str, int, int]:
    in_path = Path(job["in"])
    out_path = Path(job["out"])
    keep_path = Path(job["keep"])
    mode = job.get("mode", "lossless")
    quality = int(job.get("quality", 85))

    raw = in_path.read_bytes()
    orig_size = len(raw)

    try:
        with Image.open(io.BytesIO(raw)) as img:
            # Preserve alpha when present; convert palette/LA cleanly so WebP encoder handles it.
            if img.mode in ("P", "PA", "LA"):
                img = img.convert("RGBA")
            elif img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGBA" if "A" in img.getbands() else "RGB")

            buf = io.BytesIO()
            if mode == "lossy":
                img.save(buf, format="WEBP", lossless=False, quality=quality, method=5)
            else:
                img.save(buf, format="WEBP", lossless=True, quality=80, method=4)
            webp_bytes = buf.getvalue()
    except Exception:
        keep_path.parent.mkdir(parents=True, exist_ok=True)
        keep_path.write_bytes(b"")
        return ("error", orig_size, orig_size)

    if len(webp_bytes) < orig_size:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(webp_bytes)
        return ("converted", orig_size, len(webp_bytes))
    else:
        keep_path.parent.mkdir(parents=True, exist_ok=True)
        keep_path.write_bytes(b"")
        return ("kept", orig_size, orig_size)


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("Usage: optimize-dist-images.py <jobs.json>")
    jobs = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    if not jobs:
        return
    workers = min(max(os.cpu_count() or 4, 2), 12)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        list(pool.map(convert_one, jobs))


if __name__ == "__main__":
    main()
