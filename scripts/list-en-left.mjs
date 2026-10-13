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

const es = extract("es");
const left = [];
for (const row of keys) {
  const en = row.en || "";
  if (es[row.k] === en && en.length > 2) left.push({ k: row.k, en });
}
fs.writeFileSync("scripts/_i18n-en-left.json", JSON.stringify(left, null, 2));
console.log("es still EN:", left.length);
