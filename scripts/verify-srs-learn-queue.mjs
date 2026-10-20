/**
 * Lightweight checks for active-set learn queue + shortened SRS.
 * Run: node scripts/verify-srs-learn-queue.mjs
 *
 * Mirrors lib/learning/srs.ts + lib/learn-queue.ts (keep in sync when those change).
 */

const REVIEW_INTERVALS_SECONDS = [
  90,
  30 * 60,
  12 * 60 * 60,
  24 * 60 * 60,
  7 * 24 * 60 * 60,
  30 * 24 * 60 * 60,
];
const MAX_REVIEW_BOX = REVIEW_INTERVALS_SECONDS.length - 1;
const ACTIVE_LEARN_SET_SIZE = 20;

function calculateNextReview(previousBox, result, now = new Date()) {
  const safeBox = Math.max(0, Math.min(Number(previousBox) || 0, MAX_REVIEW_BOX));
  if (result === "again") {
    return {
      nextBox: Math.max(0, safeBox - 1),
      dueAt: new Date(now.getTime()),
      state: "LEARNING",
    };
  }
  if (safeBox >= MAX_REVIEW_BOX) {
    return {
      nextBox: MAX_REVIEW_BOX,
      dueAt: new Date(now.getTime() + REVIEW_INTERVALS_SECONDS[MAX_REVIEW_BOX] * 1000),
      state: "LEARNED",
    };
  }
  const nextBox = safeBox + 1;
  return {
    nextBox,
    dueAt: new Date(now.getTime() + REVIEW_INTERVALS_SECONDS[nextBox] * 1000),
    state: "LEARNING",
  };
}

function selectActiveLearnSet(cards, progressById, size = ACTIVE_LEARN_SET_SIZE) {
  return [...cards]
    .filter((card) => {
      const item = progressById.get(card.id);
      const state = (item?.state || "NEW").toUpperCase();
      return state !== "LEARNED" && state !== "KNOWN";
    })
    .sort((a, b) => (Date.parse(b.created_at || "") || 0) - (Date.parse(a.created_at || "") || 0))
    .slice(0, size);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const now = new Date("2026-01-15T12:00:00.000Z");

// Demote one box, not hard reset.
let r = calculateNextReview(3, "again", now);
assert(r.nextBox === 2, `again demote expected 2 got ${r.nextBox}`);
assert(r.dueAt.getTime() === now.getTime(), "again dueAt should be immediate");
assert(r.state === "LEARNING", "again stays LEARNING");

r = calculateNextReview(0, "again", now);
assert(r.nextBox === 0, "again at 0 stays 0");

// Climb to LEARNED in 6 corrects from box 0.
let box = 0;
let state = "LEARNING";
for (let i = 0; i < 5; i += 1) {
  r = calculateNextReview(box, "correct", now);
  box = r.nextBox;
  state = r.state;
  assert(state === "LEARNING", `step ${i + 1} should still be LEARNING`);
}
r = calculateNextReview(box, "correct", now);
assert(r.state === "LEARNED", `expected LEARNED after top box correct, got ${r.state}`);
assert(r.nextBox === MAX_REVIEW_BOX, "LEARNED keeps max box");

// Legacy box 7 clamps then graduates.
r = calculateNextReview(7, "correct", now);
assert(r.state === "LEARNED", "legacy box 7 correct → LEARNED");

// Active set: newest 20 non-LEARNED only.
const cards = [];
const progress = [];
for (let i = 0; i < 30; i += 1) {
  const id = `c${i}`;
  cards.push({
    id,
    target: id,
    translation: null,
    definition: null,
    example: null,
    example_translation: null,
    phonetic: null,
    created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
  });
  progress.push({
    card_id: id,
    state: i === 29 ? "LEARNED" : "NEW",
    review_box: i === 29 ? 5 : 0,
    due_at: null,
  });
}
const byId = new Map(progress.map((p) => [p.card_id, p]));
const active = selectActiveLearnSet(cards, byId);
assert(active.length === 20, `active size ${active.length}`);
assert(!active.some((c) => c.id === "c29"), "LEARNED excluded");
assert(active[0].id === "c28", `newest non-learned should be c28 got ${active[0].id}`);
assert(!active.some((c) => c.id === "c0"), "oldest NEW outside active set");

console.log("verify-srs-learn-queue: ok");
