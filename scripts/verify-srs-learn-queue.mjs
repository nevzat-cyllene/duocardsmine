/**
 * Lightweight checks for batch learn queue + 12h/24h/7d/30d SRS.
 * Run: node scripts/verify-srs-learn-queue.mjs
 *
 * Mirrors lib/learning/srs.ts + lib/learn-queue.ts (keep in sync when those change).
 */

const REVIEW_INTERVALS_SECONDS = [
  12 * 60 * 60,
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

function isNewCard(item) {
  return !item || (item.state || "NEW").toUpperCase() === "NEW";
}

function isDueForLearn(item, nowMs) {
  if (isNewCard(item)) return false;
  const state = (item.state || "").toUpperCase();
  if (state === "LEARNED" || state === "KNOWN") return false;
  if ((item.review_box || 0) <= 0) return true;
  if (!item.due_at) return true;
  return new Date(item.due_at).getTime() <= nowMs;
}

function selectNewLearnBatch(cards, progressById, size = ACTIVE_LEARN_SET_SIZE) {
  return [...cards]
    .filter((card) => isNewCard(progressById.get(card.id)))
    .sort((a, b) => (Date.parse(b.created_at || "") || 0) - (Date.parse(a.created_at || "") || 0))
    .slice(0, size);
}

function buildQueueIds(cards, progress, nowMs) {
  const progressById = new Map(progress.map((p) => [p.card_id, p]));
  const dueCards = cards.filter((card) => isDueForLearn(progressById.get(card.id), nowMs));
  const newBatch = selectNewLearnBatch(cards, progressById);
  const dueIds = new Set(dueCards.map((c) => c.id));
  return [...dueCards.map((c) => c.id), ...newBatch.filter((c) => !dueIds.has(c.id)).map((c) => c.id)];
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const now = new Date("2026-01-15T12:00:00.000Z");
const nowMs = now.getTime();

// Demote one box, not hard reset.
let r = calculateNextReview(3, "again", now);
assert(r.nextBox === 2, `again demote expected 2 got ${r.nextBox}`);
assert(r.dueAt.getTime() === now.getTime(), "again dueAt should be immediate");

// First correct → 12h
r = calculateNextReview(0, "correct", now);
assert(r.nextBox === 1, "first correct → box 1");
assert(r.dueAt.getTime() - nowMs === 12 * 60 * 60 * 1000, "first interval 12h");

// Climb: 12h → 24h → 7d → 30d → LEARNED (5 corrects from box 0)
let box = 0;
for (let i = 0; i < 4; i += 1) {
  r = calculateNextReview(box, "correct", now);
  box = r.nextBox;
  assert(r.state === "LEARNING", `step ${i + 1} LEARNING`);
}
r = calculateNextReview(box, "correct", now);
assert(r.state === "LEARNED", `expected LEARNED got ${r.state}`);

// Legacy high box clamps then graduates.
r = calculateNextReview(7, "correct", now);
assert(r.state === "LEARNED", "legacy box 7 correct → LEARNED");

// 40 NEW → first fill is newest 20 NEW only.
const cards = [];
const progress = [];
for (let i = 0; i < 40; i += 1) {
  const id = `c${i}`;
  cards.push({
    id,
    created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
  });
  progress.push({ card_id: id, state: "NEW", review_box: 0, due_at: null });
}
let ids = buildQueueIds(cards, progress, nowMs);
assert(ids.length === 20, `first batch size ${ids.length}`);
assert(ids[0] === "c39", `newest first got ${ids[0]}`);
assert(!ids.includes("c0"), "oldest NEW not in first batch");

// After first 20 are waiting LEARNING, next fill is the older 20 NEW.
for (const id of ids) {
  const row = progress.find((p) => p.card_id === id);
  row.state = "LEARNING";
  row.review_box = 1;
  row.due_at = new Date(nowMs + 12 * 60 * 60 * 1000).toISOString();
}
ids = buildQueueIds(cards, progress, nowMs);
assert(ids.length === 20, `second batch size ${ids.length}`);
assert(ids[0] === "c19", `second batch newest NEW got ${ids[0]}`);
assert(!ids.includes("c39"), "waiting first-batch card not re-introduced");

// Due/reset from previous batch jumps to the front ahead of NEW.
const dueId = "c39";
const dueRow = progress.find((p) => p.card_id === dueId);
dueRow.due_at = new Date(nowMs - 1000).toISOString();
dueRow.incorrect_reviews = 1;
dueRow.last_reviewed_at = now.toISOString();
ids = buildQueueIds(cards, progress, nowMs);
assert(ids[0] === dueId, `due card should lead queue, got ${ids[0]}`);
assert(ids.length === 21, `due + 20 NEW expected 21 got ${ids.length}`);

const box0Cards = [{ id: "box0", created_at: now.toISOString() }];
const box0Progress = [{ card_id: "box0", state: "LEARNING", review_box: 0, due_at: new Date(nowMs + 12 * 60 * 60 * 1000).toISOString() }];
assert(buildQueueIds(box0Cards, box0Progress, nowMs).includes("box0"), "box 0 stays in the learn queue");

console.log("verify-srs-learn-queue: ok");
