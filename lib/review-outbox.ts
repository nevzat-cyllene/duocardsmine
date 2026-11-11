import type { LearnCard } from "@/lib/learn-types";
import { publishProgressPatch } from "@/lib/progress-live";

export type ReviewReceipt = { reviewId: string; state: string; reviewBox: number; nextDueAt: string | null; applied?: boolean };
export type PendingReview = {
  reviewId: string; card: LearnCard; userId: string; result: "correct" | "again";
  direction: string; submittedAt: number; status: "pending" | "retry" | "failed";
};
type Options = {
  load: () => PendingReview[];
  save: (entries: PendingReview[]) => void;
  send: (entry: PendingReview) => Promise<ReviewReceipt>;
  onReceipt?: (entry: PendingReview, receipt: ReviewReceipt) => void;
};

/** Stable IDs and synchronous persistence let the UI advance independently of HTTP.
 * At most three requests run together; a failed request never blocks other cards.
 */
export class ReviewOutbox {
  private entries: PendingReview[];
  private running = new Set<string>();
  private listeners = new Set<(entry?: PendingReview, receipt?: ReviewReceipt) => void>();
  constructor(private options: Options) { this.entries = options.load(); }
  snapshot() { return [...this.entries]; }
  subscribe(listener: (entry?: PendingReview, receipt?: ReviewReceipt) => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  private emit(entry?: PendingReview, receipt?: ReviewReceipt) {
    for (const listener of this.listeners) listener(entry, receipt);
  }
  enqueue(entry: PendingReview) {
    // A second finger-tap on the same card is not a new review. A later pass
    // (the 90s continuation) must still queue behind the one already in flight.
    const existing = this.entries.find((row) => row.card.id === entry.card.id);
    if (existing) {
      const gap = entry.submittedAt - existing.submittedAt;
      if (!Number.isFinite(gap) || gap < 3000) return existing;
    }
    const next = [...this.entries, entry];
    this.options.save(next); // If storage is full, keep the visible card in place.
    this.entries = next;
    this.emit();
    void this.flush();
    return entry;
  }
  retry(includeFailed = false) {
    this.entries = this.entries.map((entry) => entry.status === "failed" && !includeFailed ? entry : ({ ...entry, status: "pending" }));
    this.options.save(this.entries);
    this.emit();
    void this.flush();
  }
  async flush(): Promise<void> {
    const ready = this.entries.filter((entry) => {
      if (entry.status !== "pending" || this.running.has(entry.reviewId)) return false;
      return !this.entries.some((row) => row.card.id === entry.card.id && row.submittedAt < entry.submittedAt);
    }).slice(0, Math.max(0, 3 - this.running.size));
    await Promise.all(ready.map(async (entry) => {
      this.running.add(entry.reviewId);
      try {
        const receipt = await this.options.send(entry);
        this.options.onReceipt?.(entry, receipt);
        const next = this.entries.filter((row) => row.reviewId !== entry.reviewId);
        this.options.save(next);
        this.entries = next;
        this.emit(entry, receipt);
      } catch (error) {
        this.entries = this.entries.map((row) => row.reviewId === entry.reviewId
          ? { ...row, status: (error as { permanent?: boolean }).permanent ? "failed" : "retry" } : row);
        try { this.options.save(this.entries); } catch { /* original persisted operation remains retryable */ }
        this.emit();
      } finally {
        this.running.delete(entry.reviewId);
        void this.flush();
      }
    }));
  }
}

const instances = new Map<string, ReviewOutbox>();
export function getReviewOutbox(userId: string): ReviewOutbox {
  const cached = instances.get(userId);
  if (cached) return cached;
  const key = `cyllene-review-outbox-v1:${userId}`;
  const outbox = new ReviewOutbox({
    load: () => {
      if (typeof window === "undefined") return [];
      try {
        const rows = JSON.parse(window.sessionStorage.getItem(key) || "[]") as PendingReview[];
        return Array.isArray(rows) ? rows.filter((row) => row.userId === userId && row.card?.id && row.reviewId)
          .map((row) => ({ ...row, status: "pending" })) : [];
      } catch { return []; }
    },
    save: (entries) => window.sessionStorage.setItem(key, JSON.stringify(entries)),
    send: async (entry) => {
      const response = await fetch("/api/reviews", {
        method: "POST", credentials: "same-origin", keepalive: true,
        headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(12000),
        body: JSON.stringify({ cardId: entry.card.id, reviewId: entry.reviewId, result: entry.result, direction: entry.direction, userId: entry.userId }),
      });
      const data = await response.json();
      if (!response.ok) throw Object.assign(new Error("Review sync failed"), { permanent: response.status >= 400 && response.status < 500 && response.status !== 401 && response.status !== 429 });
      if (data.reviewId !== entry.reviewId || typeof data.state !== "string" || typeof data.reviewBox !== "number") throw new Error("Invalid review receipt");
      return data as ReviewReceipt;
    },
    onReceipt: (entry, receipt) => publishProgressPatch({ cardId: entry.card.id, state: receipt.state, review_box: receipt.reviewBox, due_at: receipt.nextDueAt }),
  });
  instances.set(userId, outbox);
  return outbox;
}

export function pendingReviewIds(userId?: string) {
  return new Set(userId && typeof window !== "undefined" ? getReviewOutbox(userId).snapshot().map((entry) => entry.card.id) : []);
}
