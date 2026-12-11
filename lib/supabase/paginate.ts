const PAGE = 1000;
const HARD_CAP = 20_000;
const PAGE_CONCURRENCY = 4;

type PageResult<T> = {
  data: T[] | null;
  error: { message?: string } | null;
};

/**
 * Walk every page of a Supabase select. Projects often cap a single response at
 * ~1000 rows even when `.limit(2000)` is set — so home metrics used to jump
 * whenever a second fetch returned a different slice.
 */
export async function fetchAllPages<T>(
  build: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<T[]> {
  const all: T[] = [];
  const append = (result: PageResult<T>) => {
    if (result.error) throw new Error(result.error.message || "Supabase page fetch failed");
    const chunk = result.data || [];
    all.push(...chunk);
    return chunk.length === PAGE;
  };

  const first = await build(0, PAGE - 1);
  if (!append(first)) return all;

  // Page zero tells us whether pagination is needed. Once it is, fetch a small
  // bounded batch of independent ranges at a time while preserving row order.
  for (let base = PAGE; base < HARD_CAP; base += PAGE * PAGE_CONCURRENCY) {
    const starts = Array.from(
      { length: Math.min(PAGE_CONCURRENCY, (HARD_CAP - base) / PAGE) },
      (_, index) => base + index * PAGE,
    );
    const pages = await Promise.allSettled(
      starts.map((from) => Promise.resolve().then(() => build(from, from + PAGE - 1))),
    );

    let reachedEnd = false;
    for (const page of pages) {
      if (page.status === "rejected") throw page.reason;
      if (!append(page.value)) {
        reachedEnd = true;
        break;
      }
    }
    if (reachedEnd) break;
  }
  return all;
}
