import assert from "node:assert/strict";
import { moduleLoader } from "./load-ts-module.mjs";

let calls = 0, authorized = true, reverseInput = false;
let examples = [
  { english: "She takes the bus to work every morning.", turkish: "Her sabah işe otobüsle gider." },
  { english: "Please take your coat before you leave home.", turkish: "Lütfen evden çıkmadan önce montunu al." },
  { english: "We take a short break after each lesson.", turkish: "Her dersten sonra kısa bir mola veririz." },
];
const db = {
  auth: { getUser: async () => ({ data: { user: authorized ? { id: "test-user" } : null } }) },
  from: () => ({ select() { return this; }, eq() { return this; }, async maybeSingle() { return { data: { native_language: "tr", target_language: "en", cefr_level: "B1" } }; } }),
};
const load = moduleLoader({
  "next/server": { NextResponse: { json: (body, init) => new Response(JSON.stringify(body), init) } },
  "@/lib/supabase/server": { createClient: async () => db },
  "@/lib/ai/groq": { groqJson: async (system, prompt, options) => {
    calls++;
    assert.equal(options.maxAttempts, 1);
    assert.equal(options.timeoutMs, 12000);
    assert.ok(system.includes("ENTIRE meaning"));
    assert.ok(system.includes("Detect it"));
    if (reverseInput) {
      assert.ok(prompt.includes("Detect inputLanguage first"));
      return {
        target: "book", inputLanguage: "tr", translation: "kitap",
        definition: "A written work with pages.", definitionTurkish: "Sayfalardan oluşan yazılı eser.",
        examples: [
          { english: "I read a book every evening.", turkish: "Her akşam bir kitap okurum." },
          { english: "This book belongs to my sister.", turkish: "Bu kitap kız kardeşime ait." },
          { english: "He bought a new book yesterday.", turkish: "Dün yeni bir kitap aldı." },
        ],
        synonyms: ["volume"],
      };
    }
    if (prompt.includes("gloss-only")) {
      if (!prompt.includes("FULL dictionary")) return { translation: "elma" };
      return {
        translation: "elma",
        definition: "A round fruit that grows on trees.",
        definitionTurkish: "Ağaçta yetişen yuvarlak bir meyve.",
        usageNote: "Use it for the fruit, not the tree.",
        usageNoteTurkish: "Ağaç için değil, meyve için kullanılır.",
        examples: [
          { english: "She ate a red apple after lunch.", turkish: "Öğleden sonra kırmızı bir elma yedi." },
          { english: "This apple is sweet and crisp.", turkish: "Bu elma tatlı ve gevrek." },
          { english: "He bought apples at the market.", turkish: "Marketten elma aldı." },
        ],
        synonyms: ["fruit"],
      };
    }
    return { translation: "almak", definition: "To get or carry something from one place to another.", definitionTurkish: "Bir şeyi bulunduğu yerden almak veya yanında götürmek.", examples, synonyms: ["carry"] };
  } },
});
const { POST } = load("app/api/ai/card-enrich/route.ts");
async function call(target) {
  const res = await POST(new Request("http://localhost/api/ai/card-enrich", { method: "POST", body: JSON.stringify({ target, nativeLanguage: "tr", targetLanguage: "en" }) }));
  return { status: res.status, data: await res.json() };
}
let response = await call("take");
assert.equal(response.status, 200);
assert.equal(response.data.examples.length, 3);
assert.equal(calls, 1);
reverseInput = true;
response = await call("kitap");
assert.equal(response.status, 200);
assert.equal(response.data.target, "book", "Turkish lookup must resolve to an English card target");
assert.equal(response.data.translation, "kitap");
assert.equal(response.data.inputLanguage, "tr");
assert.equal(response.data.examples.length, 3);
assert.ok(response.data.examples.every((row) => /book/i.test(row.english)));
reverseInput = false;
await call("take");
assert.equal(calls, 2, "A complete dictionary should come from cache");
const sentence = "When I arrived at the station yesterday, I realized that I had forgotten the book my friend had asked me to bring to our meeting.";
assert.ok(sentence.length > 120);
assert.equal((await call(sentence)).status, 200, "Full sentences must not hit the old 120-character word limit");
examples = examples.slice(0, 2);
const before = calls;
const originalError = console.error; console.error = () => {};
response = await call("incomplete");
console.error = originalError;
assert.equal(response.status, 200, "A gloss must still save when examples are short");
assert.equal(response.data.translation, "almak");
assert.equal(response.data.examples.length, 2, "Do not pretend a short example list is complete");
assert.equal(calls, before + 1, "Two real examples already count as a dictionary");
const thinBefore = calls;
response = await call("gloss-only");
assert.equal(response.status, 200);
assert.equal(response.data.translation, "elma");
assert.equal(response.data.examples.length, 3, "A translation-only reply must be replaced by the dictionary");
assert.ok(response.data.definitionTurkish.length > 8);
assert.ok(response.data.usageNoteTurkish.length > 8);
assert.equal(calls, thinBefore + 2, "Ask once more when meanings and examples are missing");
authorized = false;
assert.equal((await call("unauthorized")).status, 401);
console.log("English enrichment: one bounded generation, three-example contract, cache, full sentences and authentication passed.");
