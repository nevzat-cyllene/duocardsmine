/**
 * One-shot helpers aren't enough — this script lists remaining ternaries.
 * Actual edits are done in-repo; run: node scripts/migrate-i18n-ku.mjs
 */
import fs from "fs";
import path from "path";

const root = process.cwd();
const hits = [];

function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    if (name === "node_modules" || name === ".next" || name === ".git") continue;
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p);
    else if (/\.(tsx|ts)$/.test(name)) {
      const text = fs.readFileSync(p, "utf8");
      const lines = text.split(/\r?\n/);
      lines.forEach((line, i) => {
        if (/language === ["']tr["']\s*\?/.test(line) || /lang === ["']tr["']\s*\?/.test(line)) {
          if (/["'`].*["'`]/.test(line)) hits.push(`${path.relative(root, p)}:${i + 1}: ${line.trim()}`);
        }
      });
    }
  }
}

walk(root);
console.log(hits.join("\n") || "(none)");
console.log("\nTotal:", hits.length);
