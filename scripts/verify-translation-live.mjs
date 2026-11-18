import assert from "node:assert/strict";
import nextEnv from "@next/env";
import { moduleLoader } from "./load-ts-module.mjs";

nextEnv.loadEnvConfig(process.cwd());
const { translateText } = moduleLoader()("lib/ai/translation.ts");
if (process.argv.includes("--extended")) {
  const text = "Yesterday, after I had finished preparing the documents for our meeting, I realized that I had sent the wrong version to Sarah. I called her immediately, but she had already left the office and would not return until Friday. If I had checked the attachment before sending the email, we would not have had to postpone the meeting. By the time she arrives tomorrow, I will have corrected every page and sent the new file to all twelve members of the team.";
  assert.ok(text.length > 400);
  const paragraph = await translateText({ text, from: "en", to: "tr", card: true });
  console.log(JSON.stringify({ text, ...paragraph }));
  assert.ok(paragraph.translation.length > 250);
  for (const re of [/dün/i, /Sarah/i, /cuma/i, /yarın/i, /on iki|12/i]) assert.match(paragraph.translation, re);
  const primary = await translateText({ text: "bank", from: "en", to: "tr", card: true });
  const alternative = await translateText({ text: "bank", from: "en", to: "tr", card: true, alternative: true, previousTranslations: [primary.translation] });
  console.log(JSON.stringify({ text: "bank", primary, alternative }));
  assert.match(primary.translation, /banka/i);
  assert.ok(!alternative.alternativeAvailable || alternative.translation !== primary.translation);
  console.log("Live extended checks: complete multi-sentence translation and word alternative passed.");
  process.exit(0);
}
const cases = [
  { text: "I have been looking forward to meeting you for a long time.", checks: [/seninle|sizinle/i, /bekliyorum/i] },
  { text: "Please send me your feedback before the deadline, and don't forget to attach the spreadsheet.", checks: [/geri bildirim/i, /son (tarih|teslim)/i, /tablo/i] },
  { text: "deadline", checks: [/son (tarih|teslim)|süre/i] },
  { text: "feedback", checks: [/geri bildirim|dönüt/i] },
  { text: "I had not seen him before he moved to London.", checks: [/Londra/i, /görmemiştim/i] },
  { text: "If you had told me earlier, I would not have cancelled the meeting.", checks: [/toplantı/i, /iptal etmezdim/i] },
  { text: "By the time you arrive tomorrow, I will have finished the report and sent it to Sarah.", checks: [/yarın/i, /rapor/i, /Sarah/i, /olacağım/i] },
  { text: "She has been working here for three years, but she hasn't decided whether she will stay next year.", checks: [/üç yıldır/i, /gelecek (yıl|sene)/i, /karar vermedi/i] },
  { text: "Although I had promised to call my sister after the meeting, I couldn't reach her because she had already left her phone at home.", checks: [/söz/i, /ulaşamadım/i, /telefon/i, /evde/i] },
  { text: "The documents must have been sent yesterday, but they haven't been received yet.", checks: [/dün/i, /gönderilmiş olmalı/i, /henüz/i] },
  { text: "Bilseydim seni aramazdım.", card: true, checks: [], targetChecks: [/would(?: not|n't) have called/i, /had known/i] },
  { text: "I", checks: [/^ben$/i] },
  { text: "went", checks: [/gitti/i] },
];
let failures = 0;
for (const entry of cases) {
  const started = Date.now();
  try {
    const result = await translateText({ text: entry.text, from: "en", to: "tr", card: entry.card ?? true });
    const failed = [...entry.checks.filter((re) => !re.test(result.translation)), ...(entry.targetChecks || []).filter((re) => !re.test(result.target))];
    if (failed.length) failures++;
    console.log(JSON.stringify({ text: entry.text, ...result, milliseconds: Date.now() - started, review: failed.map(String) }));
  } catch (error) {
    failures++;
    console.log(JSON.stringify({ text: entry.text, error: error.message }));
  }
}
const text = "I didn't know you were waiting for me.";
const primary = await translateText({ text, from: "en", to: "tr", card: true });
const alternative = await translateText({ text, from: "en", to: "tr", card: true, alternative: true, previousTranslations: [primary.translation] });
console.log(JSON.stringify({ text, primary, alternative }));
assert.ok(!alternative.alternativeAvailable || alternative.translation !== primary.translation);
// Regex checks flag sentences for human review; equivalent phrasing can be valid.
console.log(`Live grammar cases requiring review: ${failures}/${cases.length}`);
if (failures) process.exitCode = 1;
