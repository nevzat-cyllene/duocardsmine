import fs from "fs";

const keys = JSON.parse(fs.readFileSync("scripts/_i18n-keys.json", "utf8"));
const src = fs.readFileSync("lib/i18n-overlays.ts", "utf8");

function extract(lang) {
  const re =
    lang === "fr"
      ? /fr:\s*\{([\s\S]*?)\},\s*\};/
      : new RegExp(`${lang}:\\s*\\{([\\s\\S]*?)\\},\\s*${lang === "es" ? "de" : "fr"}:`);
  const block = src.match(re)?.[1] || "";
  const map = {};
  for (const m of block.matchAll(/^\s{4}(\w+):\s*"((?:\\.|[^"\\])*)"/gm)) {
    map[m[1]] = m[2].replace(/\\"/g, '"').replace(/\\n/g, "\n");
  }
  return map;
}

const es = extract("es");
const de = extract("de");
const fr = extract("fr");

const missing = { es: [], de: [], fr: [] };
const placeholderBroken = [];
const englishLeft = [];

for (const row of keys) {
  const en = row.en || "";
  for (const [lang, map] of [
    ["es", es],
    ["de", de],
    ["fr", fr],
  ]) {
    if (!map[row.k]) missing[lang].push(row.k);
    else {
      const placeholders = [...en.matchAll(/\{[^}]+\}/g)].map((m) => m[0]);
      for (const p of placeholders) {
        if (!map[row.k].includes(p)) placeholderBroken.push(`${lang}.${row.k} missing ${p}`);
      }
      if (map[row.k] === en && /[a-zA-Z]{4,}/.test(en) && !/^(Premium|Cyllene|FILL|MATCH|ASK|OK)$/i.test(en.trim())) {
        englishLeft.push(`${lang}.${row.k}`);
      }
    }
  }
}

console.log({
  counts: { es: Object.keys(es).length, de: Object.keys(de).length, fr: Object.keys(fr).length, expected: keys.length },
  missing,
  placeholderBroken: placeholderBroken.slice(0, 40),
  placeholderBrokenTotal: placeholderBroken.length,
  englishLeft: englishLeft.slice(0, 40),
  englishLeftTotal: englishLeft.length,
});
