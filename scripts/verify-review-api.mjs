import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { moduleLoader } from "./load-ts-module.mjs";

const userId = randomUUID(), cardId = randomUUID();
const initial = { state: "NEW", review_box: 0, due_at: null, total_reviews: 0, correct_reviews: 0, incorrect_reviews: 0, last_reviewed_at: null, updated_at: "2026-01-01T00:00:00Z" };
const tables = { cards: [{ id: cardId, user_id: userId, study_language: "en" }], card_progress: [{ ...initial, card_id: cardId, user_id: userId }], reviews: [] };
let failCommit = false, legacySchema = false;
class Query {
  constructor(table) { this.table = table; this.filters = []; this.operation = "select"; this.columns = "*"; }
  select(columns = "*") { this.columns = columns; return this; }
  eq(key, value) { this.filters.push((r) => key === "cards.study_language" ? tables.cards.find((c) => c.id === r.card_id)?.study_language === value : r[key] === value); return this; }
  gte(key, value) { this.filters.push((r) => r[key] >= value); return this; }
  insert(data) { this.operation = "insert"; this.value = data; return this; }
  update(data) { this.operation = "update"; this.value = data; return this; }
  maybeSingle() { this.single = true; return this; }
  single() { this.single = true; return this; }
  then(resolve, reject) { return Promise.resolve().then(() => this.execute()).then(resolve, reject); }
  execute() {
    if (legacySchema && this.columns.includes("study_language")) return { data: null, error: { code: "42703", message: "column cards.study_language does not exist" } };
    const rows = tables[this.table];
    if (failCommit && this.table === "reviews" && this.operation === "update" && this.value.response_mode === "swipe") {
      failCommit = false; return { data: null, error: { message: "Simulated lost connection after progress commit" } };
    }
    let selected = rows.filter((r) => this.filters.every((f) => f(r)));
    if (this.operation === "insert") {
      if (rows.some((r) => r.id && r.id === this.value.id)) return { data: null, error: { code: "23505" } };
      const row = { created_at: new Date().toISOString(), ...this.value }; rows.push(row); selected = [row];
    }
    if (this.operation === "update") selected.forEach((r) => Object.assign(r, this.value));
    const projected = selected.map((r) => this.columns === "*" || this.columns.includes("!") ? { ...r } : Object.fromEntries(this.columns.split(",").map((key) => [key, r[key]])));
    return { data: this.single ? projected[0] || null : projected, error: null };
  }
}
const db = { auth: { getUser: async () => ({ data: { user: { id: userId } } }) }, from: (table) => new Query(table) };
const load = moduleLoader({ "@/lib/supabase/server": { createClient: async () => db }, "next/server": { NextResponse: { json: (body, init) => new Response(JSON.stringify(body), init) } } });
const { POST } = load("app/api/reviews/route.ts");
async function call(body) { const response = await POST(new Request("http://localhost/api/reviews", { method: "POST", body: JSON.stringify({ cardId, ...body }) })); return { status: response.status, body: await response.json() }; }

const reviewId = randomUUID();
let response = await call({ reviewId, result: "correct" });
assert.equal(response.status, 200);
assert.equal(tables.card_progress[0].total_reviews, 1);
assert.equal(response.body.reviewBox, 1);
response = await call({ reviewId, result: "correct" });
assert.equal(response.status, 200);
assert.equal(tables.card_progress[0].total_reviews, 1, "Retry must not increment progress twice");
assert.equal(tables.reviews.length, 1);
response = await call({ reviewId, action: "undo" });
assert.equal(response.status, 200);
for (const key of Object.keys(initial)) assert.equal(tables.card_progress[0][key], initial[key], `Undo restores ${key}`);
assert.equal(tables.reviews[0].response_mode, "swipe_undone");
assert.equal((await call({ reviewId, action: "undo" })).status, 200, "Undo is retryable");

const interruptedId = randomUUID();
failCommit = true;
const originalError = console.error; console.error = () => {};
response = await call({ reviewId: interruptedId, result: "again" });
console.error = originalError;
assert.equal(response.status, 500);
assert.equal(tables.card_progress[0].total_reviews, 1);
response = await call({ reviewId: interruptedId, result: "again" });
assert.equal(response.status, 200);
assert.equal(tables.card_progress[0].total_reviews, 1, "Resume an applied but unacknowledged swipe");
assert.equal(tables.reviews.at(-1).response_mode, "swipe");
// A miss stays due immediately; a subsequent correct answer starts the 90s interval.
assert.equal((await call({ reviewId: randomUUID(), result: "correct" })).body.applied, true);
const beforeStale = tables.card_progress[0].total_reviews;
const stale = await call({ reviewId: randomUUID(), result: "correct" });
assert.equal(stale.status, 200, "A stale queued card must reconcile instead of trapping the learner");
assert.equal(stale.body.applied, false);
assert.equal(stale.body.reviewBox, tables.card_progress[0].review_box);
assert.equal(tables.card_progress[0].total_reviews, beforeStale, "Reconciliation does not score an early repeat");
assert.equal((await call({ reviewId: randomUUID(), result: "correct", userId: randomUUID() })).status, 401, "A persisted outbox cannot submit under a different account");
tables.card_progress[0].updated_at = "2090-01-01T00:00:00Z";
assert.equal((await call({ reviewId: interruptedId, action: "undo" })).status, 409, "Undo must not overwrite a newer update");
assert.equal((await call({ reviewId: randomUUID(), cardId: randomUUID(), result: "correct" })).status, 404);
// Production currently has the original English-only cards schema.
legacySchema = true;
tables.card_progress[0] = { ...initial, card_id: cardId, user_id: userId };
tables.reviews.length = 0;
response = await call({ reviewId: randomUUID(), result: "correct" });
assert.equal(response.status, 200, "Legacy schema must accept swipes without cards.study_language");
assert.equal(tables.card_progress[0].total_reviews, 1);
const { PATCH } = load("app/api/cards/[id]/route.ts");
const edited = await PATCH(new Request("http://localhost/api/cards/" + cardId, { method: "PATCH", body: JSON.stringify({ translation: "Saved meaning" }) }), { params: Promise.resolve({ id: cardId }) });
assert.equal(edited.status, 200, "Legacy schema must also accept card edits");
assert.equal(tables.cards[0].translation, "Saved meaning");
console.log("Review API: idempotent save, exact undo, partial-failure recovery, due-time guard and ownership checks passed.");
