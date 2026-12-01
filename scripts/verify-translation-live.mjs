import assert from "node:assert/strict";
import nextEnv from "@next/env";
import { moduleLoader } from "./load-ts-module.mjs";

nextEnv.loadEnvConfig(process.cwd());
const { translateText } = moduleLoader()("lib/ai/translation.ts");

const cases = [
  {
    text: "Because it was no longer useful, they didn't bring it back to Earth.",
    checks: [/artık|daha/i, /faydalı|yararlı|işe yaram/i, /Dünya/i, /getirmediler|geri getirmediler|geri götürmediler/i],
  },
  {
    text: "In the process, they ditched the third, now-useless, stage of the Saturn rocket.",
    checks: [/Saturn|Satürn/i, /roket/i, /üçüncü/i, /kademe|aşama/i, /attılar|bıraktılar|terk|vazgeç|çıkardılar|jettison/i],
    forbidden: [/atladılar/i],
  },
  { text: "I have been looking forward to meeting you for a long time.", checks: [/bekliyorum|bekledim/i] },
  { text: "Please send me your feedback before the deadline.", checks: [/geri bildirim|dönüt|yorum/i, /son (tarih|teslim)|süre/i] },
  { text: "deadline", checks: [/son (tarih|teslim)|süre|deadline/i] },
  { text: "I had not seen him before he moved to London.", checks: [/Londra/i, /görmemiştim|görmedim/i] },
  { text: "If you had told me earlier, I would not have cancelled the meeting.", checks: [/toplantı/i, /iptal/i] },
  { text: "She has been working here for three years.", checks: [/üç yıl|yıldır/i, /çalışıyor/i] },
  { text: "The documents must have been sent yesterday.", checks: [/dün/i, /gönderilmiş|gönderil/i] },
  { text: "They abandoned the rocket stage because it was useless.", checks: [/roket/i, /terk|bırak|vazgeç|at(tı|ıp)/i] },
  { text: "Bilseydim seni aramazdım.", card: true, checks: [], targetChecks: [/would(?: not|n't) have called/i, /had known|If I had known/i] },
  { text: "I", checks: [/ben/i] },
  { text: "went", checks: [/gitti|gittim|git/i] },
];

let failures = 0;
for (const entry of cases) {
  const started = Date.now();
  try {
    const result = await translateText({ text: entry.text, from: "en", to: "tr", card: entry.card ?? true });
    const failed = [
      ...entry.checks.filter((re) => !re.test(result.translation)),
      ...(entry.forbidden || []).filter((re) => re.test(result.translation)),
      ...(entry.targetChecks || []).filter((re) => !re.test(result.target)),
    ];
    if (failed.length) failures += 1;
    console.log(JSON.stringify({
      text: entry.text,
      translation: result.translation,
      target: result.target,
      milliseconds: Date.now() - started,
      review: failed.map(String),
    }));
  } catch (error) {
    failures += 1;
    console.log(JSON.stringify({ text: entry.text, error: error instanceof Error ? error.message : String(error) }));
  }
}

const text = "I didn't know you were waiting for me.";
const primary = await translateText({ text, from: "en", to: "tr", card: true });
const alternative = await translateText({
  text,
  from: "en",
  to: "tr",
  card: true,
  alternative: true,
  previousTranslations: [primary.translation],
});
console.log(JSON.stringify({ text, primary: primary.translation, alternative: alternative.translation, alternativeAvailable: alternative.alternativeAvailable }));
assert.ok(!alternative.alternativeAvailable || alternative.translation !== primary.translation);
console.log(`Live grammar cases requiring review: ${failures}/${cases.length}`);
if (failures) process.exitCode = 1;
