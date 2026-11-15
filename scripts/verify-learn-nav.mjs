import assert from "node:assert/strict";
import { moduleLoader } from "./load-ts-module.mjs";

const { isLearnPath, learnCardNavigation, backShouldLeaveDeck, shouldPreserveLearnQueue, deckExitStep } = moduleLoader()("lib/learn-nav.ts");

assert.equal(isLearnPath("/learn"), true);
assert.equal(isLearnPath("/practice"), false);
assert.equal(isLearnPath("/"), false);
assert.equal(learnCardNavigation("/"), "push");
assert.equal(learnCardNavigation("/learn"), "replace", "Another card must not stack history");
assert.equal(backShouldLeaveDeck("/learn", "/learn"), true, "Back from one studied card to another leaves the deck");
assert.equal(backShouldLeaveDeck("/learn", "/"), false, "Back from the deck to home stays home");
assert.equal(backShouldLeaveDeck("/", "/learn"), false);
assert.equal(shouldPreserveLearnQueue(true, 3), true);
assert.equal(shouldPreserveLearnQueue(true, 0), false);
assert.equal(shouldPreserveLearnQueue(undefined, 3), false);
assert.equal(deckExitStep("/learn", true), "back");
assert.equal(deckExitStep("/library", true), "home");
assert.equal(deckExitStep("/", true), "stay");
assert.equal(deckExitStep("/library", false), "stay", "A single back that already left the deck stays there");

function drain(paths, ensureHome) {
  let index = paths.length - 1;
  for (let steps = 0; steps < 12; steps += 1) {
    const action = deckExitStep(paths[index], ensureHome);
    if (action === "stay") return paths.slice(0, index + 1);
    if (action === "home") return [...paths.slice(0, index + 1), "/"];
    if (index === 0) return ["/"];
    index -= 1;
  }
  return ["/"];
}
assert.deepEqual(drain(["/", "/learn", "/learn"], true), ["/"], "Back from a stack of studied cards lands on home");
assert.deepEqual(drain(["/library", "/learn"], true), ["/library", "/"], "In-app back still reaches home without deleting the page underneath");
assert.deepEqual(drain(["/library"], false), ["/library"]);

const storage = new Map();
globalThis.window = {
  sessionStorage: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  },
};
const { writeLearnCache, readLearnCache, updateLearnCacheQueue, clearLearnCache } = moduleLoader()("lib/learn-cache.ts");
const streak = { streakDays: 2, todayFires: 1, dailyGoal: 5, todayGoalMet: false };
const left = {
  id: "left",
  target: "left",
  translation: "sol",
  definition: null,
  example: null,
  example_translation: null,
  phonetic: null,
  image_url: null,
  synonyms: null,
  usage_note: null,
  study_language: "en",
  progress: { state: "LEARNING", review_box: 1, due_at: "2020-01-01T00:00:00.000Z" },
};
writeLearnCache({ queue: [left], streakStats: streak, fetchedAt: 1, studyLanguage: "en", userId: "u1" });
updateLearnCacheQueue([left]);
const fresh = {
  ...left,
  id: "fresh",
  target: "fresh",
  progress: { state: "NEW", review_box: 0, due_at: null },
};
writeLearnCache({ queue: [fresh], streakStats: { ...streak, todayFires: 4 }, fetchedAt: 2, studyLanguage: "en", userId: "u1" });
const kept = readLearnCache("en");
assert.equal(kept.queue[0].id, "left", "A late prefetch must not replace the deck the learner left");
assert.equal(kept.resume, true);
assert.equal(kept.streakStats.todayFires, 4);
writeLearnCache({
  queue: [fresh],
  streakStats: streak,
  fetchedAt: 3,
  studyLanguage: "en",
}, { force: true });
assert.equal(readLearnCache("en").queue[0].id, "fresh", "Saving a new card still takes the deck");
clearLearnCache();
assert.equal(readLearnCache("en"), null);

console.log("verify-learn-nav: ok");
