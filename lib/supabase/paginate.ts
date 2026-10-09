const PAGE = 1000;
const HARD_CAP = 20_000;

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
  for (let from = 0; from < HARD_CAP; from += PAGE) {
    const to = from + PAGE - 1;
    const { data, error } = await build(from, to);
    if (error) throw new Error(error.message || "Supabase page fetch failed");
    const chunk = data || [];
    all.push(...chunk);
    if (chunk.length < PAGE) break;
  }
  return all;
}
