import os
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "brand" / "cyllene-tech-wordmark.png"
RAW = ROOT / "public" / "brand" / "cyllene-tech-wordmark-raw.png"
HEAD = Path(os.environ.get("TEMP", "/tmp")) / "cyllene-wordmark-head.png"


def export_head_png() -> Path | None:
    try:
        data = subprocess.check_output(
            [
                "git",
                "-c",
                f"safe.directory={ROOT.as_posix()}",
                "show",
                "HEAD:public/brand/cyllene-tech-wordmark.png",
            ],
            cwd=ROOT,
        )
        HEAD.write_bytes(data)
        return HEAD
    except Exception as exc:
        print("git show failed", exc)
        return None


def corner_bg(rgb: np.ndarray) -> np.ndarray:
    h, w, _ = rgb.shape
    samples = np.stack(
        [rgb[2, 2], rgb[2, w - 3], rgb[h - 3, 2], rgb[h - 3, w - 3]],
        axis=0,
    )
    return samples.mean(axis=0)


def punch(im: Image.Image, dist_cut: float = 38, soft: float = 20) -> Image.Image:
    arr = np.asarray(im.convert("RGBA")).astype(np.float32)
    rgb = arr[..., :3]
    bg = corner_bg(rgb)
    dist = np.linalg.norm(rgb - bg, axis=-1)
    blue_boost = np.clip((rgb[..., 2] - rgb[..., 0]) / 40.0, 0, 1)
    keep = dist + blue_boost * 28
    alpha = np.clip((keep - dist_cut) / soft, 0, 1) * 255.0
    alpha = np.where(dist < dist_cut * 0.55, 0, alpha)
    arr[..., 3] = alpha
    out = Image.fromarray(arr.astype(np.uint8), "RGBA")
    bbox = out.getbbox()
    if not bbox:
        raise RuntimeError("empty after punch")
    x0, y0, x1, y1 = bbox
    pad = 32
    return out.crop(
        (
            max(0, x0 - pad),
            max(0, y0 - pad),
            min(out.width, x1 + pad),
            min(out.height, y1 + pad),
        )
    )


def edge_sharpness(im: Image.Image) -> float:
    a = np.asarray(im.convert("RGBA"))[..., 3].astype(np.float32)
    gx = np.abs(np.diff(a, axis=1)).mean()
    gy = np.abs(np.diff(a, axis=0)).mean()
    return float(gx + gy)


def main() -> None:
    candidates: list[Path] = []
    head = export_head_png()
    if head:
        candidates.append(head)
    if RAW.exists():
        candidates.append(RAW)

    best = None
    best_score = -1.0
    for path in candidates:
        im = Image.open(path)
        print("src", path.name, im.size, im.mode)
        out = punch(im)
        a = np.asarray(out)[..., 3]
        content = float((a > 30).mean())
        trans = float((a == 0).mean())
        sharp = edge_sharpness(out)
        # Prefer sharp original letterforms over soft AI upscales.
        score = sharp * 12 + content * 40 + (0.2 if out.width < 900 else -8)
        print(
            f"  -> {out.size} content={content:.3f} trans={trans:.3f} sharp={sharp:.2f} score={score:.2f}"
        )
        if score > best_score:
            best = out
            best_score = score

    if best is None:
        raise SystemExit("no wordmark source")

    # Retina raster: ~1000px wide for ~172–200 CSS px
    target_w = 1000
    scale = target_w / best.width
    hi = best.resize(
        (target_w, max(1, int(round(best.height * scale)))),
        Image.Resampling.LANCZOS,
    )
    hi = hi.filter(ImageFilter.UnsharpMask(radius=1.05, percent=130, threshold=1))
    hi.save(OUT, "PNG", optimize=True)
    a = np.asarray(hi)[..., 3]
    print(
        "saved",
        OUT,
        hi.size,
        OUT.stat().st_size,
        "trans",
        float((a == 0).mean()),
        "content",
        float((a > 30).mean()),
    )


if __name__ == "__main__":
    main()
