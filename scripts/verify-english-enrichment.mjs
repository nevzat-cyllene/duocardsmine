import assert from "node:assert/strict";
import { moduleLoader } from "./load-ts-module.mjs";

let calls = 0, authorized = true;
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
  "@/lib/ai/groq": { groqJson: async (system, _prompt, options) => {
    calls++;
    assert.equal(options.maxAttempts, 1);
    assert.equal(options.timeoutMs, 12000);
    assert.ok(system.includes("ENTIRE meaning"));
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
await call("take");
assert.equal(calls, 1, "A complete dictionary should come from cache");
const sentence = "When I arrived at the station yesterday, I realized that I had forgotten the book my friend had asked me to bring to our meeting.";
assert.ok(sentence.length > 120);
assert.equal((await call(sentence)).status, 200, "Full sentences must not hit the old 120-character word limit");
examples = examples.slice(0, 2);
const before = calls;
const originalError = console.error; console.error = () => {};
response = await call("incomplete");
console.error = originalError;
assert.notEqual(response.status, 200, "Never claim three examples are ready when only two arrived");
assert.equal(calls, before + 1, "Do not start a hidden second model pass");
authorized = false;
assert.equal((await call("unauthorized")).status, 401);
console.log("English enrichment: one bounded generation, three-example contract, cache, full sentences and authentication passed.");
