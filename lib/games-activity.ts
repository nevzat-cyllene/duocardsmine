/** Light local Games hub activity — weekly + lifetime round counts only. */

export type GamesActivityGame = "match" | "fill" | "link";

export type GamesActivityCounts = {
  match: number;
  fill: number;
  link: number;
};

type DayBucket = GamesActivityCounts;

type Store = {
  days: Record<string, DayBucket>;
  lifetime: GamesActivityCounts;
};

const KEY = "cyllene-games-activity-v1";
const DAY_MS = 24 * 60 * 60 * 1000;

const emptyCounts = (): GamesActivityCounts => ({ match: 0, fill: 0, link: 0 });

function localDayKey(ts = Date.now()) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function readStore(): Store {
  if (typeof window === "undefined") return { days: {}, lifetime: emptyCounts() };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { days: {}, lifetime: emptyCounts() };
    const parsed = JSON.parse(raw) as Partial<Store>;
    const lifetime = parsed.lifetime || emptyCounts();
    return {
      days: parsed.days && typeof parsed.days === "object" ? parsed.days : {},
      lifetime: {
        match: Number(lifetime.match) || 0,
        fill: Number(lifetime.fill) || 0,
        link: Number(lifetime.link) || 0,
      },
    };
  } catch {
    return { days: {}, lifetime: emptyCounts() };
  }
}

function writeStore(store: Store) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* ignore */
  }
}

function pruneDays(days: Record<string, DayBucket>, now = Date.now()) {
  const keep = new Set<string>();
  for (let i = 0; i < 7; i += 1) keep.add(localDayKey(now - i * DAY_MS));
  const next: Record<string, DayBucket> = {};
  for (const key of keep) {
    if (days[key]) next[key] = days[key];
  }
  return next;
}

export function bumpGamesActivity(game: GamesActivityGame, at = Date.now()) {
  if (typeof window === "undefined") return;
  const store = readStore();
  const key = localDayKey(at);
  const day = store.days[key] || emptyCounts();
  day[game] += 1;
  store.days[key] = day;
  store.lifetime[game] += 1;
  store.days = pruneDays(store.days, at);
  writeStore(store);
}

export function readGamesWeekCounts(now = Date.now()): GamesActivityCounts {
  const store = readStore();
  const sums = emptyCounts();
  for (let i = 0; i < 7; i += 1) {
    const bucket = store.days[localDayKey(now - i * DAY_MS)];
    if (!bucket) continue;
    sums.match += Number(bucket.match) || 0;
    sums.fill += Number(bucket.fill) || 0;
    sums.link += Number(bucket.link) || 0;
  }
  return sums;
}

export function readGamesLifetimeCounts(): GamesActivityCounts {
  return { ...readStore().lifetime };
}

export function gamesActivityTotal(counts: GamesActivityCounts) {
  return counts.match + counts.fill + counts.link;
}
