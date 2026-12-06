import assert from "node:assert/strict";
import { moduleLoader } from "./load-ts-module.mjs";

const load = moduleLoader();
const { calculateEnglishReview, englishReviewDirection, studyDay } = load("lib/learning/english-srs.ts");
const { continuesThisSitting, reconcileLearnCards, shouldHoldForUpcomingCard } = load("lib/learn-reconcile.ts");
const { calculateNextReview } = load("lib/learning/srs.ts");
const { buildLearnQueue, requeueAgainCard, selectEnglishIntroCohort } = load("lib/learn-queue.ts");
const { readCardContent, writeCardContent, hasThreeExamples } = load("lib/card-content.ts");
const { sanitizeCardTextFields, isUnsafeLearnerText } = load("lib/example-safety.ts");
const { collectLinkExamplePairs, listLinkPuzzleCandidates, pickOrderRoundCandidates, normalizeLinkAnswer } = load("lib/link-puzzle.ts");
const { enrichFromLearnCard } = load("lib/card-dictionary.ts");
const { canAddCard } = load("lib/plan-limits.ts");
const now = new Date("2026-11-08T09:00:00.000Z");

for (const [box, seconds] of [90, 1800, 43200, 172800, 1209600, 5184000].entries()) {
  const next = calculateEnglishReview(box, "correct", now);
  assert.equal(next.nextBox, box + 1);
  assert.equal(next.dueAt.getTime() - now.getTime(), seconds * 1000);
  assert.equal(next.state, "LEARNING");
}
assert.equal(calculateEnglishReview(6, "correct", now).state, "LEARNED");
assert.equal(calculateEnglishReview(5, "again", now).nextBox, 4);
assert.equal(calculateEnglishReview(0, "again", now).dueAt.getTime() - now.getTime(), 0);
assert.equal(continuesThisSitting(calculateEnglishReview(0, "correct", now).dueAt.toISOString(), +now), true, "The 90-second step stays in this sitting");
assert.equal(continuesThisSitting(calculateEnglishReview(1, "correct", now).dueAt.toISOString(), +now), false, "The 30-minute step is a later review, not a waiting screen");
assert.equal(continuesThisSitting(null, +now), false);
assert.equal(calculateNextReview(0, "correct", now).dueAt.getTime() - now.getTime(), 43200000, "Other languages retain their schedule");
assert.equal(englishReviewDirection(0, true), "target_to_native");
assert.equal(englishReviewDirection(1, true), "native_to_target");
assert.equal(englishReviewDirection(1, false), "target_to_native");
assert.equal(studyDay("2026-11-08T21:01:00Z"), studyDay("2026-11-09T00:01:00+03:00"));

const cards = Array.from({ length: 500 }, (_, i) => ({ id: String(i), target: `word ${i}`, translation: "meaning", study_language: "en", created_at: new Date(now.getTime() - i * 1000).toISOString(), example: null, example_translation: null, definition: null, phonetic: null }));
const progress = [], history = [];
const firstCohort = buildLearnQueue(cards, progress, [], now, history, "en").queue;
assert.equal(firstCohort.length, 20, "English starts with one focused 20-card cohort");
for (const [index, card] of firstCohort.entries()) {
  progress.push({ card_id: card.id, state: "LEARNING", review_box: 1, due_at: new Date(+now + 90000).toISOString() });
  history.push({ card_id: card.id, previous_state: "NEW", created_at: new Date(+now + index).toISOString() });
}
assert.equal(buildLearnQueue(cards, progress, [], now, history, "en").queue.length, 0, "500 cards must not auto-introduce beyond 20");
assert.equal(buildLearnQueue(cards, progress, [], now, history, "en").newRemaining, 0);
const later = new Date(+now + 90000);
assert.equal(buildLearnQueue(cards, progress, [], later, history, "en").queue.length, 20, "Short reviews return when due");
for (const row of progress) row.review_box = 3;
assert.equal(selectEnglishIntroCohort(new Map(progress.map((row) => [row.card_id, row])), history, new Set(cards.map((card) => card.id))).open, false);
assert.equal(buildLearnQueue(cards, progress, [], now, history, "en").queue.length, 0, "The next cohort waits for the next daily budget after 20 introductions");
const overdue = cards.map((card) => ({ card_id: card.id, state: "LEARNING", review_box: 2, due_at: "2020-01-01T00:00:00Z" }));
assert.equal(buildLearnQueue(cards, overdue, [], now, [], "en").queue.length, 20, "A large overdue backlog must still use 20-card batches");
const mastered = [{ card_id: "0", state: "LEARNED", review_box: 6, due_at: "2020-01-01T00:00:00Z" }];
assert.equal(buildLearnQueue(cards.slice(0, 1), mastered, [], now, [], "en").queue.length, 1);
assert.equal(buildLearnQueue(cards.slice(0, 1), mastered, [], now, [], "ku").queue.length, 0);
assert.equal(buildLearnQueue(cards, [], [], now, [], "ku").queue.length, 20);
assert.deepEqual(requeueAgainCard([{ id: "b" }], { id: "a" }).map((r) => r.id), ["b", "a"]);

// Home "To learn" still counts NEW words after a cohort goes idle. They must be studyable
// once today's budget remains and nothing is due inside this sitting.
const idleNow = new Date("2026-11-10T09:00:00.000Z");
const yesterday = "2026-11-09T09:00:00.000Z";
const idleHistory = firstCohort.map((card) => ({ card_id: card.id, previous_state: "NEW", created_at: yesterday }));
const waiting = firstCohort.map((card) => ({ card_id: card.id, state: "LEARNING", review_box: 2, due_at: new Date(+idleNow + 12 * 60 * 60 * 1000).toISOString() }));
const extra = Array.from({ length: 14 }, (_, i) => ({ id: `extra-${i}`, target: `extra ${i}`, translation: "x", study_language: "en", created_at: new Date(+idleNow - i * 1000).toISOString(), example: null, example_translation: null, definition: null, phonetic: null }));
const cohortIds = new Set(firstCohort.map((card) => card.id));
const idleCards = [...cards.filter((card) => cohortIds.has(card.id)), ...extra];
const idleQueue = buildLearnQueue(idleCards, waiting, [], idleNow, idleHistory, "en");
assert.equal(idleQueue.queue.length, 14, "An idle cohort still offers the new words counted as to learn");
assert.ok(idleQueue.queue.every((card) => card.id.startsWith("extra-")));
assert.equal(idleQueue.newRemaining, 20);
const soonDue = waiting.map((row) => ({ ...row, due_at: new Date(+idleNow + 90_000).toISOString() }));
assert.equal(buildLearnQueue(idleCards, soonDue, [], idleNow, idleHistory, "en").queue.length, 0, "A 90-second return stays the active sitting");
const spentToday = [...idleHistory, ...firstCohort.map((card) => ({ card_id: card.id, previous_state: "NEW", created_at: idleNow.toISOString() }))];
assert.equal(buildLearnQueue(idleCards, waiting, [], idleNow, spentToday, "en").queue.length, 0, "The daily new-card budget still blocks another cohort");
const box0 = extra.map((card) => ({ card_id: card.id, state: "LEARNING", review_box: 0, due_at: new Date(+idleNow + 12 * 60 * 60 * 1000).toISOString() }));
const box0Queue = buildLearnQueue(idleCards, [...soonDue, ...box0], [], idleNow, spentToday, "en");
assert.equal(box0Queue.queue.length, 14, "Box 0 cards stay studyable while other reviews wait");
assert.ok(box0Queue.queue.every((card) => card.id.startsWith("extra-")));
assert.equal(shouldHoldForUpcomingCard({ parkedCount: 0, visibleCount: 0, nextDueAt: new Date(+idleNow + 90_000).toISOString(), now: +idleNow }), false, "An empty open does not sit on the white card");
assert.equal(shouldHoldForUpcomingCard({ parkedCount: 1, visibleCount: 0, nextDueAt: null, now: +idleNow }), true, "A parked 90-second card still holds this sitting");
assert.equal(shouldHoldForUpcomingCard({ parkedCount: 0, visibleCount: 2, nextDueAt: new Date(+idleNow + 90_000).toISOString(), now: +idleNow }), true);
const futureDue = new Date(+idleNow + 60 * 60 * 1000).toISOString();
const shell = { target: "w", translation: null, definition: null, example: null, example_translation: null, phonetic: null, image_url: null, synonyms: [], usage_note: null };
assert.equal(reconcileLearnCards([{ ...shell, id: "box0", progress: { state: "LEARNING", review_box: 0, due_at: futureDue } }], "en", undefined, +idleNow).length, 1, "Box 0 stays on the deck");
assert.equal(reconcileLearnCards([{ ...shell, id: "fresh", progress: { state: "NEW", review_box: 0, due_at: futureDue } }], "en", undefined, +idleNow).length, 1, "A new word stays on the deck");
assert.equal(reconcileLearnCards([{ ...shell, id: "wait", progress: { state: "LEARNING", review_box: 1, due_at: futureDue } }], "en", undefined, +idleNow).length, 0, "A future box 1 review stays out of this sitting");

const examples = [
  { english: "We take the train every morning.", turkish: "Her sabah trene bineriz." },
  { english: "Please take your coat with you.", turkish: "Lütfen montunu yanına al." },
  { english: "They take a break after lunch.", turkish: "Öğle yemeğinden sonra mola verirler." },
];
const notes = writeCardContent("My own note", { target: "take", nativeLanguage: "tr", definitionTurkish: "Almak, götürmek.", examples });
assert.ok(notes.startsWith("My own note"));
assert.deepEqual(readCardContent(notes, "take").examples, examples);
assert.equal(readCardContent(notes, "other"), null);
assert.equal(readCardContent("{bad json}"), null);
assert.ok(hasThreeExamples({ examples }));
assert.equal(hasThreeExamples({ examples: [examples[0], examples[0], examples[1]] }), false);
const word = { ...cards[0], target: "take", notes };
assert.equal(enrichFromLearnCard(word).examples.length, 3);
assert.equal(enrichFromLearnCard(word).definitionTurkish, "Almak, götürmek.");
assert.equal(collectLinkExamplePairs(word).length, 3, "Saved examples work without browser cache");
const original = { ...cards[0], target: "Turn off the light.", translation: "Işığı kapat." };
assert.equal(isUnsafeLearnerText(original.target), false);
assert.equal(sanitizeCardTextFields(original, true).target, original.target);
assert.equal(collectLinkExamplePairs(original)[0].english, original.target);
const longer = { ...original, target: "I would like to visit my grandparents after work tomorrow" };
assert.equal(collectLinkExamplePairs(longer).length, 1, "Long original sentences are eligible");
const state = { turn: 5, byNorm: { [normalizeLinkAnswer(examples[2].english)]: { lastOutcome: "miss", revisitTurns: [2], nextTurn: 2 } }, recentNorms: [] };
assert.equal(listLinkPuzzleCandidates(word).length, 1, "A card offers one sentence, not three separate exercises");
const firstPuzzle = listLinkPuzzleCandidates(word)[0];
const learnedState = { turn: 5, byNorm: { [normalizeLinkAnswer(firstPuzzle.displaySentence)]: { lastOutcome: "correct", dueAt: +now + 86400000, nextTurn: 20 } }, recentNorms: [] };
const [extra] = pickOrderRoundCandidates([word], 1, { targetLanguage: "en" }, learnedState, +now);
assert.equal(extra.availability, "extra", "A single-card deck can start another round immediately");
assert.equal(extra.sentenceNorm, firstPuzzle.answerNorm, "Extra practice keeps the selected example");
const selected = { ...word, example: examples[2].english, example_translation: examples[2].turkish };
assert.equal(listLinkPuzzleCandidates(selected)[0].displaySentence, examples[2].english, "Use the user's selected example");
assert.equal(pickOrderRoundCandidates([selected], 1, { targetLanguage: "en" }, state, +now)[0].puzzle.displaySentence, examples[2].english);
const storage = new Map();
globalThis.window = { localStorage: { getItem: (key) => storage.get(key) || null, setItem: (key, value) => storage.set(key, value), removeItem: (key) => storage.delete(key) } };
const { skipLinkSentence, readLinkSrsState, isLinkSentenceEligible, recordLinkSentenceResult, writeLinkSrsState } = load("lib/link-seen.ts");
const orderCards = examples.map(({ english, turkish }, index) => ({
  ...cards[index], target: english, translation: turkish,
  ...(index === 0 ? { state: "LEARNING", review_box: 1, due_at: new Date(+now + 86400000).toISOString() } : {}),
}));
const opts = { targetLanguage: "en" };
const pickNext = () => pickOrderRoundCandidates(orderCards, 3, opts, readLinkSrsState(), +now);
assert.equal(pickNext()[0].card.id, orderCards[0].id, "Practiced cards retain priority");
recordLinkSentenceResult(pickNext()[0].sentenceNorm, true, +now);
const next = pickNext();
assert.deepEqual(next.filter((item) => item.availability === "scheduled").map((item) => item.card.id), ["1", "2"], "Fresh cards outside Practiced can supply the next round");
for (const [index, item] of next.filter((item) => item.availability === "scheduled").entries()) {
  recordLinkSentenceResult(item.sentenceNorm, true, +now + index + 1);
}
const replay = pickNext();
assert.deepEqual(replay.map((item) => item.availability), ["extra", "extra", "extra"], "A fully cooling deck stays playable");
const repeated = replay[0].sentenceNorm;
const beforeReplay = readLinkSrsState().byNorm[repeated];
const afterReplay = recordLinkSentenceResult(repeated, true, +now + 10);
assert.deepEqual(afterReplay, { ...beforeReplay, lastAt: +now + 10 }, "Extra practice preserves the scheduled review");
assert.notEqual(pickNext()[0].sentenceNorm, repeated, "Extra practice rotates the least recently played sentence first");
const repeatState = readLinkSrsState();
const waitingMiss = replay[1].sentenceNorm;
repeatState.byNorm[waitingMiss] = { ...repeatState.byNorm[waitingMiss], lastOutcome: "miss", nextTurn: repeatState.turn + 3, revisitTurns: [repeatState.turn + 3] };
writeLinkSrsState(repeatState);
assert.equal(pickNext().find((item) => item.sentenceNorm === waitingMiss).availability, "extra", "Future miss revisits cannot deadlock the next round");
skipLinkSentence(waitingMiss, +now + 11);
assert.equal(pickNext().at(-1).availability, "skipped", "A skipped sentence comes after other playable sentences");
skipLinkSentence("skipped sentence", +now);
const skipped = readLinkSrsState().byNorm["skipped sentence"];
assert.equal(skipped.strength, 0, "Skipping does not count as learning");
assert.deepEqual(skipped.revisitTurns, [], "Skipping does not start the failure ladder");
assert.equal(isLinkSentenceEligible(skipped, 50, +now + 1000), false, "Skipped sentences do not immediately return");
assert.equal(isLinkSentenceEligible(skipped, 50, +now + 900000), true);
delete globalThis.window;
assert.equal(canAddCard("FREE", 20).ok, false);
assert.equal(canAddCard("FREE", 19).ok, true);
assert.equal(canAddCard("PREMIUM", 500).ok, true);
console.log("English learning: production SRS, 500-card workload, language isolation, saved content, Order and plan limits passed.");
