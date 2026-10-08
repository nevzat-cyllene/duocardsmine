"""Apply the new column logo: black → transparent, never crop the mark. Install paths unchanged."""
from __future__ import annotations

import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SRC_IN = Path(
    r"C:\Users\nevza\.cursor\projects\c-Users-nevza-OneDrive-Masa-st-DUOCARDSM-NE"
    r"\assets\c__Users_nevza_AppData_Roaming_Cursor_User_workspaceStorage_"
    r"c82ba7038a3031a4cb65ef8c3be34285_images_"
    r"Glossy_Blue_Bar_Chart_with_Classical_Pillar-5b225759-da65-4651-b075-8e940543a6d7.png"
)
BRAND = ROOT / "public" / "brand"
ICONS = ROOT / "public" / "icons"
PUBLIC = ROOT / "public"
LOG = ROOT / "scripts" / "apply-logo.log"


def log(msg: str) -> None:
    with LOG.open("a", encoding="utf-8") as f:
        f.write(msg + "\n")
    try:
        print(msg)
    except UnicodeEncodeError:
        print(msg.encode("ascii", "replace").decode("ascii"))


def knock_out_black(rgb: Image.Image) -> Image.Image:
    """Make near-black canvas transparent; keep blue bars + white pillar intact."""
    arr = np.array(rgb.convert("RGBA"), dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
    chroma = np.maximum(np.maximum(r, g), b) - np.minimum(np.minimum(r, g), b)

    # Hard black / near-black void
    void = (luma <= 18) & (chroma <= 14)
    # Soft falloff around logo edges (dark gray)
    soft = (luma <= 42) & (chroma <= 28) & ~void

    alpha = np.full(luma.shape, 255.0, dtype=np.float32)
    alpha[soft] = np.clip((luma[soft] - 8.0) / 34.0, 0, 1) * 255.0
    alpha[void] = 0

    # Protect saturated blues and bright pillar / metal highlights
    protect = ((b > r + 8) & (b > 40)) | ((luma > 55) & (chroma < 90)) | (luma > 140)
    alpha[protect] = np.maximum(alpha[protect], 245)

    a_img = Image.fromarray(np.clip(alpha, 0, 255).astype(np.uint8), mode="L")
    a_img = a_img.filter(ImageFilter.GaussianBlur(0.55))
    alpha = np.array(a_img).astype(np.float32)
    alpha[void] = 0
    alpha[protect] = np.maximum(alpha[protect], 240)

    out = arr.copy()
    out[:, :, 3] = np.clip(alpha, 0, 255).astype(np.uint8)
    return Image.fromarray(out.astype(np.uint8), "RGBA")


def trim_transparent(img: Image.Image, pad: int = 24) -> Image.Image:
    """Trim empty transparent margins only — does not cut into the logo."""
    bbox = img.split()[-1].getbbox()
    if not bbox:
        return img
    l, t, r, b = bbox
    l = max(0, l - pad)
    t = max(0, t - pad)
    r = min(img.width, r + pad)
    b = min(img.height, b + pad)
    return img.crop((l, t, r, b))


def fit_contain(img: Image.Image, size: int, pad_ratio: float = 0.1) -> Image.Image:
    """Square canvas, full logo visible (object-contain). Never crops."""
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    inner = max(1, int(size * (1 - pad_ratio * 2)))
    fitted = img.copy()
    fitted.thumbnail((inner, inner), Image.Resampling.LANCZOS)
    ox = (size - fitted.width) // 2
    oy = (size - fitted.height) // 2
    canvas.paste(fitted, (ox, oy), fitted)
    return canvas


def fit_maskable(img: Image.Image, size: int) -> Image.Image:
    base = Image.new("RGBA", (size, size), (236, 245, 252, 255))
    vignette = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(vignette)
    for i in range(size // 2, 0, -1):
        val = int(255 * (i / (size / 2)) ** 1.4)
        draw.ellipse([size // 2 - i, size // 2 - i, size // 2 + i, size // 2 + i], fill=val)
    wash = Image.new("RGBA", (size, size), (210, 230, 248, 255))
    base = Image.composite(wash, base, vignette)

    inner = int(size * 0.62)
    fitted = img.copy()
    fitted.thumbnail((inner, inner), Image.Resampling.LANCZOS)
    ox = (size - fitted.width) // 2
    oy = (size - fitted.height) // 2
    base.paste(fitted, (ox, oy), fitted)
    return base


def main() -> None:
    if LOG.exists():
        LOG.unlink()
    if not SRC_IN.exists():
        raise SystemExit(f"missing source: {SRC_IN}")

    BRAND.mkdir(parents=True, exist_ok=True)
    ICONS.mkdir(parents=True, exist_ok=True)

    # Keep a project-local copy of the uploaded asset
    dest_src = BRAND / "source-logo.png"
    shutil.copy2(SRC_IN, dest_src)
    log(f"copied source -> {dest_src}")

    src = Image.open(dest_src).convert("RGBA")
    log(f"source={src.size}")

    mark = knock_out_black(src)
    mark = trim_transparent(mark, pad=32)
    # Extra breathing room so bases/capitals never kiss the frame
    pad_x = max(20, mark.width // 20)
    pad_y = max(28, mark.height // 16)
    padded = Image.new("RGBA", (mark.width + pad_x * 2, mark.height + pad_y * 2), (0, 0, 0, 0))
    padded.paste(mark, (pad_x, pad_y), mark)
    mark = padded
    log(f"mark={mark.size} (full logo, no crop)")

    # Native-aspect transparent hero
    scale = 1200 / mark.width
    hero = mark.resize((1200, max(1, int(mark.height * scale))), Image.Resampling.LANCZOS)
    square = fit_contain(mark, 1024, pad_ratio=0.08)

    targets = {
        BRAND / "logo-mark-raw.png": mark,
        BRAND / "logo-transparent.png": hero,
        BRAND / "logo-mark.png": square,
        ICONS / "logo.png": square,
        PUBLIC / "icon.png": fit_contain(mark, 192, pad_ratio=0.06),
        PUBLIC / "apple-touch-icon.png": fit_contain(mark, 180, pad_ratio=0.08),
        ICONS / "icon-192.png": fit_contain(mark, 192, pad_ratio=0.08),
        ICONS / "icon-512.png": fit_contain(mark, 512, pad_ratio=0.08),
        ICONS / "maskable-192.png": fit_maskable(mark, 192),
        ICONS / "maskable-512.png": fit_maskable(mark, 512),
    }

    for path, image in targets.items():
        image.save(path, "PNG")
        a = np.array(image.split()[-1])
        log(f"wrote {path.relative_to(ROOT)} {image.size} opaque={(a > 10).mean():.4f}")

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
    log("done")


if __name__ == "__main__":
    main()
