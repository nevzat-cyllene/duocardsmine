import assert from "node:assert/strict";
import { moduleLoader } from "./load-ts-module.mjs";

const patches = [];
const load = moduleLoader({ "@/lib/progress-live": { publishProgressPatch: (patch) => patches.push(patch) } });
const { ReviewOutbox } = load("lib/review-outbox.ts");
const pending = [], sent = [];
let persisted = [], fail = false;
const receipt = (entry) => ({ reviewId: entry.reviewId, state: "LEARNING", reviewBox: 1, nextDueAt: "2090-01-01T00:00:00Z" });
const options = {
  load: () => structuredClone(persisted),
  save: (rows) => { persisted = structuredClone(rows); },
  send: (entry) => {
    sent.push(entry.reviewId);
    return new Promise((resolve, reject) => pending.push(() => fail ? reject(new Error("Connection lost")) : resolve(receipt(entry))));
  },
};
const box = new ReviewOutbox(options);
const entries = Array.from({ length: 6 }, (_, i) => ({ reviewId: `review-${i}`, userId: "owner", card: { id: `card-${i}`, target: `Word ${i}` }, submittedAt: i, result: "correct", direction: "target_to_native", status: "pending" }));
for (const entry of entries) box.enqueue(entry);
assert.equal(persisted.length, 6, "Every swipe is durable before the response arrives");
assert.equal(sent.length, 3, "Slow requests have bounded concurrency");
box.enqueue({ ...entries[0], reviewId: "accidental-double-tap" });
assert.equal(persisted.length, 6, "Double taps cannot submit the same pending card twice");
box.enqueue({ ...entries[0], reviewId: "continuation", submittedAt: 10_000 });
assert.equal(persisted.length, 7, "A later pass of the same card queues behind the review still syncing");
assert.equal(sent.includes("continuation"), false, "The continuation waits until the earlier review finishes");
const drain = async () => { while (pending.length) { pending.shift()(); await new Promise((resolve) => setImmediate(resolve)); } };
await drain();
assert.equal(box.snapshot().length, 0);
assert.equal(sent.length, 7);
assert.ok(sent.indexOf("review-0") < sent.indexOf("continuation"), "The later pass is sent only after the earlier review");

fail = true;
box.enqueue(entries[0]);
await drain();
assert.equal(box.snapshot()[0].status, "retry");
assert.equal(persisted[0].reviewId, entries[0].reviewId);
fail = false;
box.retry();
await drain();
assert.equal(sent.at(-1), entries[0].reviewId, "A lost response retries the same operation ID");
assert.equal(persisted.length, 0);

persisted = [{ ...entries[1] }];
const reloaded = new ReviewOutbox(options);
void reloaded.flush();
await drain();
assert.equal(sent.at(-1), entries[1].reviewId, "Reload resumes a persisted swipe");
assert.equal(persisted.length, 0);
const noStorage = new ReviewOutbox({ ...options, save: () => { throw new Error("Storage full"); } });
assert.throws(() => noStorage.enqueue(entries[2]));
assert.equal(noStorage.snapshot().length, 0, "A storage failure cannot optimistically discard the card");

// Real cache + progress modules reproduce the old home-cache resurrection.
const storage = new Map();
globalThis.window = { sessionStorage: { getItem: (key) => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) }, dispatchEvent() {} };
globalThis.CustomEvent = class { constructor(name, options) { this.detail = options?.detail; } };
const actual = moduleLoader();
const { writeLearnCache, readLearnCache } = actual("lib/learn-cache.ts");
const { publishProgressPatch } = actual("lib/progress-live.ts");
const { writeHomeCache, readHomeCache } = actual("lib/home-cache.ts");
const { reconcileLearnCards, selectLearnRefill } = actual("lib/learn-reconcile.ts");
const card = { id: "a", target: "hello", study_language: "en", progress: { state: "NEW", review_box: 0, due_at: null } };
const payload = { queue: [card], studyLanguage: "en", streakStats: {}, fetchedAt: Date.now() };
writeHomeCache({ cards: [{ id: "a", state: "NEW" }], learn: payload, studyLanguage: "en" });
publishProgressPatch({ cardId: "a", state: "LEARNING", review_box: 1, due_at: "2090-01-01T00:00:00Z" });
assert.equal(readHomeCache().learn.queue.length, 0, "Home queue must be patched along with dashboard counters");
writeLearnCache(payload);
assert.equal(readLearnCache("en").queue.length, 0, "Late home prefetch cannot resurrect a reviewed card");
assert.equal(reconcileLearnCards([card]).length, 0, "Focus and stale server queues also respect receipts");
publishProgressPatch({ cardId: "a", state: "NEW", review_box: 0, due_at: null });
assert.equal(reconcileLearnCards([card]).length, 1, "Undo can restore the card immediately");
const due = { ...card, id: "due", progress: { state: "LEARNING", review_box: 1, due_at: "2020-01-01T00:00:00Z" } };
const fresh = { ...card, id: "fresh" };
assert.deepEqual(
  selectLearnRefill([card], [card, due, fresh], new Set(["a", "due"]), "en").map((row) => row.id),
  ["due", "fresh"],
  "The next batch is appended before the visible stack ends without duplicating it",
);
delete globalThis.window;
console.log("Review outbox: slow requests, rapid swipes, retries, reload recovery, storage failure, stale home/focus caches and undo passed.");
