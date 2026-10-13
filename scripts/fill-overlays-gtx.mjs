/**
 * Fill remaining English leftovers via Google Translate unofficial endpoint.
 */
import fs from "fs";

const keys = JSON.parse(fs.readFileSync("scripts/_i18n-keys.json", "utf8"));
const left = JSON.parse(fs.readFileSync("scripts/_i18n-en-left.json", "utf8"));
const leftSet = new Set(left.map((x) => x.k));

async function gtx(text, tl) {
  const url =
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${tl}&dt=t&q=` +
    encodeURIComponent(text);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`gtx ${res.status}`);
  const data = await res.json();
  return (data?.[0] || []).map((p) => p[0]).join("");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function extractBlock(src, lang) {
  const re =
    lang === "fr"
      ? /fr:\s*\{([\s\S]*?)\},\s*\};/
      : new RegExp(`${lang}:\\s*\\{([\\s\\S]*?)\\},\\s*${lang === "es" ? "de" : "fr"}:`);
  const block = src.match(re)?.[1] || "";
  const map = {};
  const order = [];
  for (const m of block.matchAll(/^\s{4}(\w+):\s*"((?:\\.|[^"\\])*)"/gm)) {
    order.push(m[1]);
    map[m[1]] = m[2].replace(/\\"/g, '"').replace(/\\n/g, "\n");
  }
  return { map, order };
}

function dump(map, order) {
  return order.map((k) => `    ${k}: ${JSON.stringify(map[k] ?? "")},`).join("\n");
}

const src = fs.readFileSync("lib/i18n-overlays.ts", "utf8");
const es = extractBlock(src, "es");
const de = extractBlock(src, "de");
const fr = extractBlock(src, "fr");

// Also fill keys where de/fr still equal EN
const enByKey = Object.fromEntries(keys.map((r) => [r.k, r.en || ""]));

let i = 0;
const todo = keys.filter((r) => {
  const en = r.en || "";
  if (!en || en.length < 2) return false;
  return es.map[r.k] === en || de.map[r.k] === en || fr.map[r.k] === en || leftSet.has(r.k);
});

console.log("to fill", todo.length);

for (const row of todo) {
  i += 1;
  const en = row.en;
  process.stdout.write(`\r${i}/${todo.length} ${row.k}                    `);
  try {
    if (es.map[row.k] === en) {
      es.map[row.k] = await gtx(en, "es");
      await sleep(40);
    }
    if (de.map[row.k] === en) {
      de.map[row.k] = await gtx(en, "de");
      await sleep(40);
    }
    if (fr.map[row.k] === en) {
      fr.map[row.k] = await gtx(en, "fr");
      await sleep(40);
    }
  } catch (e) {
    console.error("\nfail", row.k, e.message);
    await sleep(500);
  }
}

const out = `/** UI overlays for es / de / fr */
export const I18N_OVERLAYS: {
  es: Record<string, string>;
  de: Record<string, string>;
  fr: Record<string, string>;
} = {
  es: {
${dump(es.map, es.order)}
  },
  de: {
${dump(de.map, de.order)}
  },
  fr: {
${dump(fr.map, fr.order)}
  },
};
`;

fs.writeFileSync("lib/i18n-overlays.ts", out);
console.log("\ndone");
