const fs = require("fs");
const path = process.argv[2];
if (!path) {
  console.error("Usage: node scripts/parse-duo-csv.js <csv-path>");
  process.exit(1);
}

const raw = fs.readFileSync(path, "utf8");

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const n = text[i + 1];
    if (inQuotes) {
      if (c === '"' && n === '"') {
        field += '"';
        i++;
        continue;
      }
      if (c === '"') {
        inQuotes = false;
        continue;
      }
      field += c;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      continue;
    }
    if (c === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (c === "\n" || c === "\r") {
      if (c === "\r" && n === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
      continue;
    }
    field += c;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function normalize(value) {
  return value
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase("en-US")
    .replace(/[.,!?;:]+$/g, "")
    .replace(/\s+/g, " ");
}

const rows = parseCsv(raw);
const header = rows[0].map((h) => h.trim());
const idx = Object.fromEntries(header.map((h, i) => [h, i]));
const cards = [];
const seen = new Set();

for (const r of rows.slice(1)) {
  const front = (r[idx.front] || "").trim();
  const back = (r[idx.back] || "").trim();
  const hint = (r[idx.hint] || "").trim();
  if (!front) continue;
  const key = normalize(front);
  if (!key || seen.has(key)) continue;
  seen.add(key);
  const looksLikeExample = hint && /[A-Za-z]/.test(hint) && hint.length > 8;
  cards.push({
    target: front,
    normalized_target: key,
    translation: back || null,
    example: looksLikeExample ? hint : null,
    usage_note: looksLikeExample ? null : hint || null,
    source: "duo-export",
  });
}

fs.mkdirSync("data", { recursive: true });
fs.writeFileSync("data/duo-cards.json", JSON.stringify(cards));
console.log(`parsed ${cards.length} unique cards`);
