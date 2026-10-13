/**
 * Merges es/de/fr into lib/i18n.ts from scripts/_i18n-es-de-fr.json
 * Run: node scripts/merge-i18n-es-de-fr.mjs
 */
import fs from "fs";
import path from "path";

const root = process.cwd();
const i18nPath = path.join(root, "lib", "i18n.ts");
const src = fs.readFileSync(i18nPath, "utf8");
const translations = JSON.parse(
  fs.readFileSync(path.join(root, "scripts", "_i18n-es-de-fr.json"), "utf8"),
);

const start = src.indexOf("const messages = ");
const end = src.indexOf("} as const satisfies");
if (start < 0 || end < 0) throw new Error("Could not find messages block");
const body = src.slice(start + "const messages = ".length, end + 1);
const messages = new Function(`return (${body})`)();

const missing = [];
const empty = [];
const enCopies = [];

for (const key of Object.keys(messages)) {
  const row = messages[key];
  const t = translations[key];
  if (!t) {
    missing.push(key);
    continue;
  }
  for (const lang of ["es", "de", "fr"]) {
    const val = t[lang];
    if (!val || !String(val).trim()) empty.push(`${key}.${lang}`);
    else if (val === row.en) enCopies.push(`${key}.${lang}`);
  }
  messages[key] = {
    tr: row.tr,
    en: row.en,
    ku: row.ku,
    es: t.es,
    de: t.de,
    fr: t.fr,
  };
}

const extra = Object.keys(translations).filter((k) => !messages[k]);
if (missing.length || empty.length) {
  console.error("MISSING", missing);
  console.error("EMPTY", empty);
  process.exit(1);
}

function escapeStr(s) {
  return JSON.stringify(s);
}

function emitLoc(loc) {
  const keys = ["tr", "en", "ku", "es", "de", "fr"];
  const parts = keys.map((k) => `${k}: ${escapeStr(loc[k])}`);
  const oneLine = `{ ${parts.join(", ")} }`;
  if (oneLine.length <= 100) return oneLine;
  return `{\n    ${parts.join(",\n    ")},\n  }`;
}

const lines = [];
lines.push(`export type UiLanguage = "tr" | "en" | "ku" | "es" | "de" | "fr";`);
lines.push("");
lines.push(`type Loc = { tr: string; en: string; ku: string; es: string; de: string; fr: string };`);
lines.push("");
lines.push("const messages = {");
for (const [key, loc] of Object.entries(messages)) {
  lines.push(`  ${key}: ${emitLoc(loc)},`);
}
lines.push("} as const satisfies Record<string, Loc>;");
lines.push("");
lines.push("export type MessageKey = keyof typeof messages;");
lines.push("");
lines.push("export function t(lang: UiLanguage, key: MessageKey): string {");
lines.push("  const row = messages[key];");
lines.push("  return row[lang] || row.en;");
lines.push("}");
lines.push("");
lines.push(
  "export function tFill(lang: UiLanguage, key: MessageKey, vars: Record<string, string | number>): string {",
);
lines.push("  let out = t(lang, key);");
lines.push("  for (const [k, v] of Object.entries(vars)) {");
lines.push('    out = out.replaceAll(`{${k}}`, String(v));');
lines.push("  }");
lines.push("  return out;");
lines.push("}");
lines.push("");

fs.writeFileSync(i18nPath, lines.join("\n"), "utf8");

console.log("Wrote", i18nPath);
console.log("Keys:", Object.keys(messages).length);
console.log("Extra translation keys (ignored):", extra.length);
console.log("English-identical (review):", enCopies.length, enCopies.slice(0, 15));
