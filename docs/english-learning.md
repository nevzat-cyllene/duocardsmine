# English learning behavior

## Source and scope

The English schedule follows the published DuoCards ladder: 90 seconds, 30 minutes,
12 hours, 2 days, 2 weeks, 2 months. Recognition and recall alternate in the early
boxes. DuoCards does not publish every internal transition; our one-box demotion
and immediate missed-card loop are explicit product choices.

- https://duocards.com/en/faqs/
- https://app.duocards.com/library/s/how-to-make-language-learning-with-flashcards-as-effective-as-possible

The published free-tier 20-card addition limit is separate from our learning
workload policy: introduce at most 20 new English cards per Istanbul calendar day
as one focused cohort. A missed card moves to the end of that same cohort and stays
there until answered correctly. No next cohort is introduced until every member
passes the 90-second and 30-minute checks (box 3). Due reviews
remain available after that budget is used. Other languages keep their existing
schedule. Existing due dates are not mass-rescheduled.
Each English server queue contains at most 20 cards, including overdue reviews.
The client prepares the continuation while five cards remain and appends it to
the visible stack, so that implementation window does not appear as a level or
page transition. A card answered correctly for the first time becomes eligible
again after the published 90-second interval; it can join that continuation as
soon as it is due.

## Content

English creation uses one dictionary response for meaning and exactly three unique
bilingual examples. It waits for a typing pause, uses a bounded request, and shows
an explicit retry state on incomplete results. User edits are not overwritten by a
late response. Original authored English text is never replaced by a safety template.
The English target box also accepts a native-language lookup: Turkish input is
resolved to an English card target, while the Turkish meaning and three English–Turkish
example pairs are filled together.

Dictionary examples and the native definition are stored in a versioned suffix in
the existing `cards.notes` text column. `lib/card-content.ts` is the sole codec; it
preserves preceding personal notes and rejects metadata for a different headword.
This requires no database migration. The selected example remains in the existing
`example` and `example_translation` columns for older consumers. Legacy cards are
not bulk-regenerated, and no paid AI backfill runs during deployment.

Order reads saved sentences and saved examples before transient dictionary data.
English puzzles accept 3–16 tokens / 180 characters. Each card uses one sentence:
its original sentence input, selected example, or a short saved example. Completing
that sentence never unlocks the card's remaining dictionary examples. Original multiword inputs are
eligible; newer content is preferred, while due misses take precedence. Assisted
answers do not count as clean recall. New card data refreshes subsequent rounds
without disrupting a round already in play.
Show answer is available immediately. Skip excludes the sentence from scoring and
pauses it for 15 minutes without starting the failure ladder. Long boards scroll
on small screens, with answer and skip controls above the tiles.

## Review persistence

Each swipe carries a stable UUID. A server-written review journal stores the
previous and next progress snapshots in `reviews.answer_text`; its `response_mode`
is `swipe_pending`, `swipe`, or `swipe_undone`. Only committed `swipe` rows count
toward activity and the daily introduction budget.

The deck persists a swipe in a per-user browser outbox before starting the 160 ms
exit animation. The next card therefore does not wait for the review API. Up to
three review requests sync in the background, using the same UUID on retries and
after a reload. Pending card IDs and locally acknowledged progress are removed from
cached, focused, and freshly fetched queues, so an old home prefetch cannot show a
card again before it is due. Undo becomes available after the matching server
receipt arrives.

Progress updates compare the stored timestamp and review count before writing.
Retries can finish an interrupted write without incrementing twice. Undo restores
the snapshot only if no newer update exists; it never resets the whole card.
If another tab already reviewed a displayed card, the API returns its current
progress as a reconciliation receipt instead of a blocking early-review error.
This is a recoverable journal over the existing REST schema, not a multi-table SQL
transaction. Concurrent daily-budget checks across separate devices are not an
atomic global quota. A future database RPC can make both operations transactional.
The deployed original cards schema has no `study_language` column. Review, edit,
and queue reads retry without that column and treat those legacy cards as English;
the daily-budget query also avoids the language join on that schema. No database
migration is required for this compatibility path.

## Verification

`npm run test:srs` executes production TypeScript modules, not copied algorithms.
It covers intervals, language isolation, a 500-card workload, source preservation,
content persistence, Order selection, plan limits, duplicate review requests,
undo, partial-write recovery and ownership checks. Database and model boundaries
are mocked in these tests; they do not establish live provider latency or translation
accuracy. Production builds additionally check the actual Next.js application.

Premium payment collection remains the existing waitlist flow. No payment provider,
price, subscription activation or changes to other language quotas are introduced.
