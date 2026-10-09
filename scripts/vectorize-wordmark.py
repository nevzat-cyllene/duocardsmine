"""Build a crisp SVG wordmark from the transparent PNG silhouette."""
from __future__ import annotations

import re
import sys
from pathlib import Path

import numpy as np
import vtracer
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PNG = ROOT / "public" / "brand" / "cyllene-tech-wordmark.png"
SIL = ROOT / "public" / "brand" / "_wordmark-silhouette.png"
SVG = ROOT / "public" / "brand" / "cyllene-tech-wordmark.svg"


def main() -> None:
    im = Image.open(PNG).convert("RGBA")
    arr = np.asarray(im)
    alpha = arr[..., 3]
    # Black logo on white — VTracer keeps letter paths as dark fills.
    sil = np.full((arr.shape[0], arr.shape[1], 3), 255, dtype=np.uint8)
    sil[alpha > 40] = 0
    Image.fromarray(sil, "RGB").save(SIL)

    tmp_svg = ROOT / "public" / "brand" / "_wordmark-trace.svg"
    vtracer.convert_image_to_svg_py(
        str(SIL),
        str(tmp_svg),
        colormode="binary",
        hierarchical="stacked",
        mode="spline",
        filter_speckle=6,
        color_precision=6,
        layer_difference=16,
        corner_threshold=60,
        length_threshold=4.0,
        max_iterations=10,
        splice_threshold=45,
        path_precision=3,
    )
    raw_svg = tmp_svg.read_text(encoding="utf-8")
    tmp_svg.unlink(missing_ok=True)
    SIL.unlink(missing_ok=True)

    gradient = """
  <defs>
    <linearGradient id="cylleneBlue" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#5BA0FF"/>
      <stop offset="45%" stop-color="#2F6FE0"/>
      <stop offset="100%" stop-color="#0A2468"/>
    </linearGradient>
  </defs>
"""
    svg = re.sub(r"(<svg\b[^>]*>)", r"\1" + gradient, raw_svg, count=1)

    # Drop pure-white background slabs; paint dark letter paths with brand gradient.
    svg = re.sub(
        r'fill\s*=\s*"#(?:[fF]{3,6}|ffffff)"',
        'fill="none"',
        svg,
    )
    svg = re.sub(
        r'fill\s*=\s*"#(?:0{3,6}|000000)"',
        'fill="url(#cylleneBlue)"',
        svg,
    )
    svg = (
        svg.replace('fill="white"', 'fill="none"')
        .replace('fill="black"', 'fill="url(#cylleneBlue)"')
        .replace("fill='#ffffff'", 'fill="none"')
        .replace("fill='#000000'", 'fill="url(#cylleneBlue)"')
    )

    SVG.write_text(svg, encoding="utf-8")
    sys.stdout.buffer.write(f"ok bytes={SVG.stat().st_size}\n".encode("ascii"))


if __name__ == "__main__":
    main()
