"""Extract full Cyllene columns from source-logo.jpg + generate app icons."""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "public" / "brand" / "source-logo.jpg"
BRAND = ROOT / "public" / "brand"
ICONS = ROOT / "public" / "icons"
PUBLIC = ROOT / "public"
LOG = ROOT / "scripts" / "extract-logo.log"

# Manual crop of the five rising columns (4 blue bars + classical pillar),
# measured on the 1024x1024 source — capitals + full bases/shadows (stop before CYLLENE TECH text ~y640).
COLUMN_BOX = (295, 205, 765, 622)  # left, top, right, bottom


def log(msg: str) -> None:
    with LOG.open("a", encoding="utf-8") as f:
        f.write(msg + "\n")


def make_transparent(rgb_img: Image.Image) -> Image.Image:
    """Knock out paper-white / light-gray background; keep columns + soft shadows."""
    arr = np.array(rgb_img.convert("RGBA"))
    r = arr[:, :, 0].astype(np.float32)
    g = arr[:, :, 1].astype(np.float32)
    b = arr[:, :, 2].astype(np.float32)
    luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
    chroma = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

    # Hard transparent: flat paper
    paper = (luma >= 236) & (chroma <= 18)
    # Soft edge: light gray around columns
    soft = (luma >= 218) & (chroma <= 22)

    alpha = np.full(luma.shape, 255.0, dtype=np.float32)
    alpha[soft] = np.clip((236 - luma[soft]) / 18.0, 0, 1) * 255.0
    alpha[paper] = 0

    # Protect saturated blue and structured pillar pixels from being faded away
    protect = ((b > r + 12) & (b > 60)) | ((chroma < 55) & (luma < 230) & (luma > 90))
    alpha[protect] = np.maximum(alpha[protect], 230)

    # Slight blur on alpha for anti-aliased edges
    a_img = Image.fromarray(alpha.astype(np.uint8), mode="L")
    a_img = a_img.filter(ImageFilter.GaussianBlur(0.6))
    alpha = np.array(a_img).astype(np.float32)
    alpha[paper] = 0

    out = arr.copy()
    out[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def trim_alpha(img: Image.Image, pad: int = 16) -> Image.Image:
    bbox = img.split()[-1].getbbox()
    if not bbox:
        return img
    l, t, r, b = bbox
    l = max(0, l - pad)
    t = max(0, t - pad)
    r = min(img.width, r + pad)
    b = min(img.height, b + pad)
    return img.crop((l, t, r, b))


def fit_square(img: Image.Image, size: int, pad_ratio: float = 0.08) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    inner = int(size * (1 - pad_ratio * 2))
    fitted = img.copy()
    fitted.thumbnail((inner, inner), Image.Resampling.LANCZOS)
    ox = (size - fitted.width) // 2
    oy = (size - fitted.height) // 2
    canvas.paste(fitted, (ox, oy), fitted)
    return canvas


def fit_maskable(img: Image.Image, size: int) -> Image.Image:
    # Soft brand wash (no hard white card)
    base = Image.new("RGBA", (size, size), (236, 245, 252, 255))
    # subtle radial-ish vignette via resized gradient
    vignette = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(vignette)
    for i in range(size // 2, 0, -1):
        val = int(255 * (i / (size / 2)) ** 1.4)
        draw.ellipse([size // 2 - i, size // 2 - i, size // 2 + i, size // 2 + i], fill=val)
    wash = Image.new("RGBA", (size, size), (210, 230, 248, 255))
    base = Image.composite(wash, base, vignette)

    inner = int(size * 0.58)
    fitted = img.copy()
    fitted.thumbnail((inner, inner), Image.Resampling.LANCZOS)
    ox = (size - fitted.width) // 2
    oy = (size - fitted.height) // 2
    base.paste(fitted, (ox, oy), fitted)
    return base


def main() -> None:
    if LOG.exists():
        LOG.unlink()
    log("start")
    src = Image.open(SRC).convert("RGBA")
    log(f"source={src.size} box={COLUMN_BOX}")

    # Debug guides on full source
    dbg = src.copy()
    draw = ImageDraw.Draw(dbg)
    draw.rectangle([COLUMN_BOX[0], COLUMN_BOX[1], COLUMN_BOX[2] - 1, COLUMN_BOX[3] - 1], outline=(0, 140, 255, 255), width=3)
    dbg.save(BRAND / "_debug-columns.png")

    cropped = src.crop(COLUMN_BOX)
    mark = make_transparent(cropped)
    mark = trim_alpha(mark, pad=28)
    # Extra bottom breathing room so bases never sit on the frame edge
    bottom_pad = max(36, mark.height // 18)
    padded = Image.new("RGBA", (mark.width, mark.height + bottom_pad), (0, 0, 0, 0))
    padded.paste(mark, (0, 0), mark)
    mark = padded
    log(f"mark={mark.size}")

    # Wide hero asset (native aspect)
    scale = 1600 / mark.width
    hero = mark.resize((1600, max(1, int(mark.height * scale))), Image.Resampling.LANCZOS)
    square = fit_square(mark, 1024, pad_ratio=0.08)

    targets = {
        BRAND / "logo-mark.png": square,
        BRAND / "logo-transparent.png": hero,
        BRAND / "logo-mark-raw.png": mark,
        ICONS / "logo.png": square,
        PUBLIC / "icon.png": fit_square(mark, 64, pad_ratio=0.04),
        PUBLIC / "apple-touch-icon.png": fit_square(mark, 180, pad_ratio=0.08),
        ICONS / "icon-192.png": fit_square(mark, 192, pad_ratio=0.08),
        ICONS / "icon-512.png": fit_square(mark, 512, pad_ratio=0.08),
        ICONS / "maskable-192.png": fit_maskable(mark, 192),
        ICONS / "maskable-512.png": fit_maskable(mark, 512),
    }

    for path, image in targets.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        image.save(path, "PNG")
        a = np.array(image.split()[-1])
        log(f"wrote {path.name} {image.size} opaque={(a > 10).mean():.4f}")

    # Replace old green "notes" SVG favicon with a simple column mark SVG
    svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <rect width="128" height="128" rx="28" fill="#EEF5FC"/>
  <rect x="22" y="78" width="14" height="28" rx="3" fill="#1565C0"/>
  <rect x="42" y="62" width="14" height="44" rx="3" fill="#1565C0"/>
  <rect x="62" y="44" width="14" height="62" rx="3" fill="#1565C0"/>
  <rect x="82" y="28" width="18" height="78" rx="3" fill="#F7FAFC" stroke="#1565C0" stroke-width="3"/>
  <rect x="87" y="34" width="2.5" height="66" rx="1" fill="#1565C0"/>
  <rect x="92.5" y="34" width="2.5" height="66" rx="1" fill="#1565C0"/>
  <rect x="98" y="34" width="2.5" height="66" rx="1" fill="#1565C0"/>
</svg>
"""
    (PUBLIC / "icon.svg").write_text(svg, encoding="utf-8")
    log("wrote icon.svg")
    log("done")


if __name__ == "__main__":
    main()
