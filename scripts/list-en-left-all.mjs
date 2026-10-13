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
    map[m[1]] = m[2].replace(/\\"/g, '"');
  }
  return map;
}

const maps = { es: extract("es"), de: extract("de"), fr: extract("fr") };
for (const lang of ["es", "de", "fr"]) {
  const left = keys.filter((r) => {
    const en = r.en || "";
    return en.length > 2 && maps[lang][r.k] === en;
  });
  console.log(lang, left.length, left.slice(0, 8).map((x) => x.k).join(", "));
}
