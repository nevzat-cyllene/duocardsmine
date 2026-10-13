/**
 * Builds lib/i18n-overlays.ts from scripts/_i18n-keys.json
 * Uses MyMemory free API with caching; falls back to English only if request fails.
 */
import fs from "fs";
import path from "path";

const ROOT = process.cwd();
const keys = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/_i18n-keys.json"), "utf8"));
const cachePath = path.join(ROOT, "scripts/_i18n-overlay-cache.json");
const cache = fs.existsSync(cachePath)
  ? JSON.parse(fs.readFileSync(cachePath, "utf8"))
  : { es: {}, de: {}, fr: {} };

const LANG_PAIR = { es: "en|es", de: "en|de", fr: "en|fr" };

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function translate(text, lang) {
  const hit = cache[lang]?.[text];
  if (hit) return hit;
  if (!text || !text.trim()) return text;
  // Brand / mode titles: keep as-is
  if (/^(Cyllene|Premium|FILL|MATCH|ASK|SPEAK|LISTEN|TEST|COMPREHENSION|ROLEPLAY|MISTAKES)$/i.test(text.trim())) {
    cache[lang][text] = text;
    return text;
  }
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 450))}&langpair=${LANG_PAIR[lang]}`;
  try {
    const res = await fetch(url);
    const data = await res.json();
    const out = (data?.responseData?.translatedText || text).trim();
    // MyMemory sometimes returns "INVALID" or the same with quota messages
    if (!out || /MYMEMORY WARNING|INVALID SOURCE/i.test(out)) {
      cache[lang][text] = text;
      return text;
    }
    cache[lang][text] = out;
    return out;
  } catch {
    cache[lang][text] = text;
    return text;
  }
}

function esc(s) {
  return JSON.stringify(s);
}

async function main() {
  const es = {};
  const de = {};
  const fr = {};
  let i = 0;
  for (const row of keys) {
    i += 1;
    const en = row.en || row.tr || row.k;
    process.stdout.write(`\r${i}/${keys.length} ${row.k}          `);
    es[row.k] = await translate(en, "es");
    await sleep(80);
    de[row.k] = await translate(en, "de");
    await sleep(80);
    fr[row.k] = await translate(en, "fr");
    await sleep(80);
    if (i % 20 === 0) {
      fs.writeFileSync(cachePath, JSON.stringify(cache));
    }
  }
  fs.writeFileSync(cachePath, JSON.stringify(cache));

  const body = `/** Auto-generated UI overlays — do not edit by hand; regenerate via scripts/build-i18n-overlays.mjs */
export const I18N_OVERLAYS: {
  es: Record<string, string>;
  de: Record<string, string>;
  fr: Record<string, string>;
} = {
  es: {
${Object.entries(es).map(([k, v]) => `    ${k}: ${esc(v)},`).join("\n")}
  },
  de: {
${Object.entries(de).map(([k, v]) => `    ${k}: ${esc(v)},`).join("\n")}
  },
  fr: {
${Object.entries(fr).map(([k, v]) => `    ${k}: ${esc(v)},`).join("\n")}
  },
};
`;
  fs.writeFileSync(path.join(ROOT, "lib/i18n-overlays.ts"), body);
  console.log("\nWrote lib/i18n-overlays.ts", Object.keys(es).length, "keys");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
