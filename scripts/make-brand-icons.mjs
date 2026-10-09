import sharp from "sharp";
import fs from "fs";
import path from "path";

const src = process.argv[2];
if (!src || !fs.existsSync(src)) {
  console.error("Source image missing:", src);
  process.exit(1);
}

fs.mkdirSync("public/brand", { recursive: true });
fs.mkdirSync("public/icons", { recursive: true });

const meta = await sharp(src).metadata();
console.log("source", meta.width, meta.height);

const w = meta.width;
const h = meta.height;
// Keep the column + bars only — drop corner circuits and bottom wordmark.
const left = Math.round(w * 0.28);
const top = Math.round(h * 0.14);
const width = Math.round(w * 0.44);
const height = Math.round(h * 0.34);

await sharp(src)
  .extract({ left, top, width, height })
  .trim({ threshold: 32 })
  .png()
  .toFile("public/brand/logo-mark-raw.png");

const raw = await sharp("public/brand/logo-mark-raw.png").metadata();
console.log("raw mark", raw.width, raw.height);

const size = 1024;
const mark = await sharp("public/brand/logo-mark-raw.png")
  .resize(Math.round(size * 0.8), Math.round(size * 0.8), {
    fit: "contain",
    background: { r: 255, g: 255, b: 255, alpha: 0 },
  })
  .png()
  .toBuffer();

await sharp({
  create: {
    width: size,
    height: size,
    channels: 4,
    background: { r: 255, g: 255, b: 255, alpha: 1 },
  },
})
  .composite([{ input: mark, gravity: "centre" }])
  .png()
  .toFile("public/brand/logo-mark.png");

// Transparent mark for in-app UI
await sharp("public/brand/logo-mark-raw.png")
  .resize(512, 512, {
    fit: "contain",
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .png()
  .toFile("public/brand/logo-transparent.png");

async function writeOpaquePng(size, out, pad = 0.78) {
  const mark = await sharp("public/brand/logo-mark-raw.png")
    .resize(Math.round(size * pad), Math.round(size * pad), {
      fit: "contain",
      background: { r: 245, g: 247, b: 250, alpha: 0 },
    })
    .png()
    .toBuffer();
  // Chrome install requires fully opaque "any" icons — never ship transparency.
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 245, g: 247, b: 250, alpha: 1 },
    },
  })
    .composite([{ input: mark, gravity: "centre" }])
    .flatten({ background: "#F5F7FA" })
    .png()
    .toFile(out);
}

for (const s of [192, 512]) {
  await writeOpaquePng(s, `public/icons/icon-${s}.png`, 0.78);
  await writeOpaquePng(s, `public/icons/maskable-${s}.png`, 0.62);
}

await writeOpaquePng(180, "public/apple-touch-icon.png", 0.78);
await writeOpaquePng(192, "public/icon.png", 0.78);

// Simple SVG favicon that references the mark isn't needed — keep PNG favicon via layout.
console.log("brand icons written");
