import assert from "node:assert/strict";
import { moduleLoader } from "./load-ts-module.mjs";

const load = moduleLoader();
const { CardTranslationController } = load("lib/card-translation.ts");
const requests = [];
const controller = new CardTranslationController("en", "tr", { target: "", translation: "" }, () => {}, (body, signal) =>
  new Promise((resolve, reject) => requests.push({ body, signal, resolve, reject })));
const result = (translation, target, alternativeAvailable = true) => ({ translation, target, inputLanguage: "en", alternativeAvailable });
const tick = () => new Promise((resolve) => setImmediate(resolve));
const debounce = () => new Promise((resolve) => setTimeout(resolve, 480));

controller.changeTarget("I had not seen him before he moved to London.");
await debounce();
assert.equal(requests.length, 1);
assert.equal(requests[0].body.alternative, false);
requests[0].resolve(result("Londra'ya taşınmadan önce onu görmemiştim.", requests[0].body.text));
await tick();
const full = controller.state.translation;
const alternative = controller.lookup();
assert.equal(requests[1].body.alternative, true);
assert.deepEqual(requests[1].body.previousTranslations, [full]);
requests[1].resolve(result("Onu, Londra'ya taşınmasından önce hiç görmemiştim.", requests[1].body.text));
await alternative;
assert.notEqual(controller.state.translation, full);

// A manual lookup is invalidated immediately, even before the next automatic request begins.
const old = controller.lookup();
controller.changeTarget("I");
assert.equal(requests[2].signal.aborted, true);
requests[2].resolve(result("OLD TRANSLATION", requests[2].body.text));
await old;
assert.equal(controller.state.target, "I");
assert.equal(controller.state.translation, "");
await debounce();
assert.equal(requests[3].body.text, "I", "Single-letter words are translated");
requests[3].resolve(result("Ben", "I"));
await tick();
assert.equal(controller.state.translation, "Ben");

// A swapped reply must not replace the typed word or sentence with its Turkish.
controller.changeTarget("I love you");
await debounce();
requests[4].resolve({ translation: "I love you", target: "Seni seviyorum", inputLanguage: "tr", alternativeAvailable: true });
await tick();
assert.equal(controller.state.target, "I love you");
assert.equal(controller.state.translation, "Seni seviyorum");
controller.changeTarget("book");
await debounce();
requests[5].resolve({ translation: "book", target: "kitap", inputLanguage: "tr", alternativeAvailable: true });
await tick();
assert.equal(controller.state.target, "book", "An unmarked Turkish gloss stays in the bottom field");
assert.equal(controller.state.translation, "kitap");

// Erase and restore one letter, including a complete delete, must reset alternatives.
controller.changeTarget("");
controller.changeTarget("I");
await debounce();
assert.equal(requests.length, 7);
assert.equal(requests[6].body.alternative, false);
assert.deepEqual(requests[6].body.previousTranslations, []);
controller.changeTranslation("Elle yazdığım çeviri");
requests[6].resolve(result("Do not overwrite the manual edit", "I"));
await tick();
assert.equal(controller.state.translation, "Elle yazdığım çeviri");

const failed = controller.lookup();
requests[7].reject(new Error("Provider unavailable"));
await failed;
assert.equal(controller.state.translation, "Elle yazdığım çeviri");
assert.equal(controller.state.error, "translationFailed");
assert.equal(controller.state.lookingUp, false);
const noAlternative = controller.lookup();
requests[8].resolve(result("", "I", false));
await noAlternative;
assert.equal(controller.state.translation, "Elle yazdığım çeviri");
assert.equal(controller.state.notice, "translationNoAlternative");

controller.changeTarget("book");
const beforeLanguageChange = controller.lookup(false);
controller.configure("en", "de");
requests[9].resolve(result("kitap", "book"));
await beforeLanguageChange;
assert.equal(controller.state.translation, "");
await debounce();
assert.equal(requests[10].body.to, "de");
requests[10].resolve(result("Buch", "book"));
await tick();
assert.equal(controller.state.translation, "Buch");
controller.changeTarget("x".repeat(2001));
assert.equal(controller.state.error, "translationTooLong");
await debounce();
assert.equal(requests.length, 11, "Over-limit input is never silently truncated");
controller.cancel();

const reverseRequests = [];
const reverseController = new CardTranslationController("en", "tr", { target: "", translation: "" }, () => {}, (body, signal) =>
  new Promise((resolve) => reverseRequests.push({ body, signal, resolve })));
reverseController.changeTarget("Bilseydim seni arardım.");
await debounce();
reverseRequests[0].resolve({
  translation: "Bilseydim seni arardım.",
  target: "I would have called you if I had known.",
  inputLanguage: "tr",
  alternativeAvailable: true,
});
await tick();
assert.equal(reverseController.state.target, "I would have called you if I had known.");
assert.equal(reverseController.state.translation, "Bilseydim seni arardım.");
reverseController.cancel();

const saved = new CardTranslationController("en", "tr", { target: "book", translation: "Kitap (elle düzenlendi)" }, () => {}, () => { throw new Error("No request on edit open"); });
saved.configure("en", "tr");
assert.equal(saved.state.translation, "Kitap (elle düzenlendi)");
saved.cancel();

let replies = [], calls = [];
const providerLoad = moduleLoader({ "@/lib/ai/groq": { groqJson: async (system, user, options) => {
  calls.push({ system, text: user, options });
  const reply = replies.shift();
  if (reply instanceof Error) throw reply;
  return reply;
} } });
const { translateText } = providerLoad("lib/ai/translation.ts");
const sentence = "When I arrived at the station yesterday, I realized that I had forgotten the book my friend had asked me to bring.";
const complete = "Dün istasyona vardığımda, arkadaşımın getirmemi istediği kitabı unuttuğumu fark ettim.";
replies = [{ translation: "kitap" }, { translation: complete }];
assert.equal((await translateText({ text: sentence, from: "en", to: "tr" })).translation, complete);
assert.equal(calls.length, 2, "A one-word reply to a long sentence gets a corrective pass");
assert.equal(calls[0].text, sentence, "The original text is the user message, without a dictionary wrapper");
assert.equal(calls[0].options.model, process.env.GROQ_CHAT_MODEL || "openai/gpt-oss-20b", "A sentence uses the dictionary example model");
assert.equal(calls[0].options.temperature, 0.25);
assert.equal(calls[0].options.reasoningEffort, undefined, "Dictionary example calls do not raise reasoning effort");
assert.match(calls[0].system, /learner-dictionary example/);
assert.doesNotMatch(calls[0].system, /Translate every sentence and ordinary word/);
replies = [{ translation: "kısa" }, { translation: "kısa" }];
await assert.rejects(() => translateText({ text: sentence, from: "en", to: "tr" }), /INVALID_TRANSLATION/);
replies = [{ translation: "I would have called you if I had known.", inputLanguage: "tr" }];
const reverse = await translateText({ text: "Bilseydim seni arardım.", from: "en", to: "tr", card: true });
assert.equal(reverse.translation, "Bilseydim seni arardım.");
assert.equal(reverse.target, "I would have called you if I had known.");
const swappedSentence = "Seni seviyorum.";
replies = [{ translation: swappedSentence, inputLanguage: "tr" }];
const keptSentence = await translateText({ text: "I love you.", from: "en", to: "tr", card: true });
assert.equal(keptSentence.target, "I love you.");
assert.equal(keptSentence.translation, swappedSentence);
replies = [{ translation: "kitap", inputLanguage: "tr" }];
const keptWord = await translateText({ text: "book", from: "en", to: "tr", card: true });
assert.equal(keptWord.target, "book");
assert.equal(keptWord.translation, "kitap");
replies = [{ translation: "kitap", inputLanguage: "tr" }, { translation: "kitap", inputLanguage: "tr" }];
await assert.rejects(() => translateText({ text: "kitap", from: "en", to: "tr", card: true }), /UNTRANSLATED_TEXT/, "A reverse lookup must not pass through a copied source word");
replies = [{ target: "MUST NOT REPLACE USER TEXT", translation: "Kitap.", alternativeAvailable: true }];
const duplicate = await translateText({ text: "book", from: "en", to: "tr", alternative: true, previousTranslations: ["kitap"] });
assert.equal(duplicate.alternativeAvailable, false);
assert.equal(duplicate.target, "book");
const beforeDirect = calls.length;
replies = [{ translation: "Seninle tanışmayı uzun zamandır dört gözle bekliyorum.", inputLanguage: "en" }];
const direct = await translateText({ text: "I have been looking forward to meeting you for a long time.", from: "en", to: "tr", card: true });
assert.match(direct.translation, /bekliyorum/);
assert.equal(calls.length, beforeDirect + 1, "A valid sentence must not be rewritten by a second generation");

const beforeWord = calls.length;
replies = [{ translation: "deadline" }, { translation: "son tarih" }];
assert.equal((await translateText({ text: "deadline", from: "en", to: "tr" })).translation, "son tarih");
assert.equal(calls[beforeWord].options.model, process.env.GROQ_TRANSLATION_MODEL || "openai/gpt-oss-120b", "A single word stays on the dedicated translation model");
assert.equal(calls[beforeWord].options.temperature, 0);
assert.equal(calls[beforeWord].options.reasoningEffort, "medium");
assert.match(calls[beforeWord].system, /Translate every sentence and ordinary word/);
replies = [{ translation: "deadline" }, { translation: "deadline" }];
await assert.rejects(() => translateText({ text: "deadline", from: "en", to: "tr" }), /UNTRANSLATED_TEXT/);
const beforePhrase = calls.length;
replies = [{ translation: "Deadline gelmeden feedback gönder." }, { translation: "Son tarihten önce geri bildirim gönder." }];
assert.equal((await translateText({ text: "Send feedback before the deadline.", from: "en", to: "tr" })).translation, "Son tarihten önce geri bildirim gönder.");
assert.equal(calls[beforePhrase].options.model, process.env.GROQ_CHAT_MODEL || "openai/gpt-oss-20b");
assert.equal(calls[beforePhrase].options.temperature, 0.25);
assert.equal(calls[beforePhrase].options.reasoningEffort, undefined);
replies = [{ translation: "Deadline gelmeden feedback gönder." }, { translation: "Deadline gelmeden feedback gönder." }];
await assert.rejects(() => translateText({ text: "Send feedback before the deadline.", from: "en", to: "tr" }), /UNTRANSLATED_TEXT/);
for (const text of ["Microsoft", "internet"]) {
  replies = [{ translation: text }, { translation: text, unchangedIsCorrect: true, retainedTerms: [text] }];
  assert.equal((await translateText({ text, from: "en", to: "tr" })).translation, text, "Legitimate proper names and loanwords must not be mistranslated");
}
replies = [{ translation: "Sarah bugün geldi." }, { translation: "Sarah bugün geldi.", retainedTerms: ["Sarah"] }];
assert.equal((await translateText({ text: "Sarah arrived today.", from: "en", to: "tr" })).translation, "Sarah bugün geldi.");
replies = [{ translation: "Onu her sabah ararım." }, { translation: "Onu her sabah ararım.", retainedTerms: ["her"] }];
assert.equal((await translateText({ text: "I call her every morning.", from: "en", to: "tr" })).translation, "Onu her sabah ararım.", "Shared spellings can be valid native words, not untranslated source words");
replies = [{ translation: "123" }];
assert.equal((await translateText({ text: "123", from: "en", to: "tr" })).translation, "123");
replies = [{ translation: "Aynı dilde metin" }];
assert.equal((await translateText({ text: "Aynı dilde metin", from: "tr", to: "tr" })).translation, "Aynı dilde metin");
replies = [new Error("Groq unavailable")];
await assert.rejects(() => translateText({ text: "book", from: "en", to: "tr" }), /unavailable/, "Do not replace a failed AI translation with a random dictionary gloss");

let authorized = true, apiRequest;
const apiLoad = moduleLoader({
  "next/server": { NextResponse: { json: (body, init) => new Response(JSON.stringify(body), init) } },
  "@/lib/supabase/server": { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: authorized ? { id: "test" } : null } }) } }) },
  "@/lib/ai/translation": { translateText: async (body) => { apiRequest = body; return result("Tam çeviri", body.text); } },
});
const { POST } = apiLoad("app/api/translate/route.ts");
const post = (body) => POST(new Request("http://localhost/api/translate", { method: "POST", body: JSON.stringify(body) }));
assert.equal((await post({ text: 42 })).status, 400);
assert.equal((await post({ text: "ok", from: "__proto__" })).status, 400);
assert.equal((await post({ text: "x".repeat(2001) })).status, 400);
const longText = `${sentence} `.repeat(5).trim();
const response = await post({ text: longText, from: "en", to: "tr", card: true, alternative: true, previousTranslations: ["Önceki", 4] });
assert.equal(response.status, 200);
assert.equal(apiRequest.text, longText, "More than 400 characters must arrive intact");
assert.deepEqual(apiRequest.previousTranslations, ["Önceki"]);
assert.match(response.headers.get("Cache-Control"), /no-store/);
authorized = false;
assert.equal((await post({ text: "book" })).status, 401);

// Check the actual provider boundary: drafts/reasoning must never reach the card.
const originalFetch = globalThis.fetch;
const originalKey = process.env.GROQ_API_KEY;
process.env.GROQ_API_KEY = "test-only-key";
try {
  let networkCalls = 0;
  let providerReply = { choices: [{ finish_reason: "stop", message: { content: '{"translation":"son tarih"}' } }] };
  globalThis.fetch = async (_url, init) => {
    networkCalls++;
    const body = JSON.parse(init.body);
    assert.equal(body.reasoning_effort, "medium");
    assert.equal(body.messages[1].content, "deadline");
    return new Response(JSON.stringify(providerReply));
  };
  const { groqJson } = moduleLoader()("lib/ai/groq.ts");
  const options = { model: "openai/gpt-oss-120b", reasoningEffort: "medium", finalContentOnly: true, maxCompletionTokens: 4096, maxAttempts: 1 };
  assert.equal((await groqJson("Translate", "deadline", options)).translation, "son tarih");
  providerReply = { choices: [{ finish_reason: "stop", message: { content: "", reasoning: '{"translation":"unfinished draft"}' } }] };
  await assert.rejects(() => groqJson("Translate", "deadline", options), /empty response/);
  providerReply = { choices: [{ finish_reason: "length", message: { content: '{"translation":"partial sentence"}' } }] };
  await assert.rejects(() => groqJson("Translate", "deadline", options), /incomplete response/);
  const beforeAbort = networkCalls;
  await assert.rejects(() => groqJson("Translate", "deadline", { ...options, signal: AbortSignal.abort() }));
  assert.equal(networkCalls, beforeAbort);
} finally {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY = originalKey;
}
console.log("Translation: stale responses, retyping, manual edits, alternatives, complete sentences, reverse input, copied/untranslated words, proper names, final-output validation, cancellation and API validation passed.");
