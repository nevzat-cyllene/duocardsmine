import fs from "fs";

const src = fs.readFileSync("lib/i18n.ts", "utf8");
const keys = [...src.matchAll(/^\s{2}(\w+):\s*\{/gm)].map((m) => m[1]);
const rows = [];
for (const k of keys) {
  const block = src.match(new RegExp(`${k}:\\s*\\{([\\s\\S]*?)\\n\\s{2}\\w+:`, "m"));
  // Fallback: grab until next top-level key-ish
  let chunk = "";
  const start = src.indexOf(`${k}:`);
  if (start < 0) continue;
  const open = src.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < src.length; i += 1) {
    if (src[i] === "{") depth += 1;
    if (src[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        chunk = src.slice(open, i + 1);
        break;
      }
    }
  }
  const en = chunk.match(/en:\s*"((?:\\.|[^"\\])*)"/)?.[1] ?? "";
  const tr = chunk.match(/tr:\s*"((?:\\.|[^"\\])*)"/)?.[1] ?? "";
  const ku = chunk.match(/ku:\s*"((?:\\.|[^"\\])*)"/)?.[1] ?? "";
  rows.push({ k, tr, en, ku });
}
fs.writeFileSync("scripts/_i18n-keys.json", JSON.stringify(rows, null, 2));
console.log("keys", rows.length, "with en", rows.filter((r) => r.en).length);
