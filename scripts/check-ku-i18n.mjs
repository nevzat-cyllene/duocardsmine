import fs from "fs";
import path from "path";

const root = process.cwd();

// 1) Ternaries
const hits = [];
function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    if (name === "node_modules" || name === ".next" || name === ".git") continue;
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p);
    else if (/\.(tsx|ts)$/.test(name)) {
      const text = fs.readFileSync(p, "utf8");
      text.split(/\r?\n/).forEach((line, i) => {
        if (/language === ["']tr["']\s*\?/.test(line) || /\btr\s*\?\s*["'`]/.test(line)) {
          hits.push(`${path.relative(root, p)}:${i + 1}: ${line.trim().slice(0, 140)}`);
        }
      });
    }
  }
}
walk(path.join(root, "components"));
walk(path.join(root, "app"));
walk(path.join(root, "lib"));
console.log("=== ternaries ===");
console.log(hits.join("\n") || "(none)");
console.log("count", hits.length);

// 2) i18n ku coverage via TS compile shape - parse messages object keys that miss ku:
const i18n = fs.readFileSync(path.join(root, "lib/i18n.ts"), "utf8");
const start = i18n.indexOf("const messages = {");
const end = i18n.indexOf("} as const");
const body = i18n.slice(start, end);
const keyRe = /^\s{2}(\w+):\s*\{([\s\S]*?)\n\s{2}\}/gm;
let m;
const missing = [];
let total = 0;
while ((m = keyRe.exec(body))) {
  total++;
  const block = m[2];
  if (!/\bku:\s*/.test(block)) missing.push(m[1]);
}
console.log("\n=== i18n keys ===", total, "missing ku:", missing.length, missing.slice(0, 20));
