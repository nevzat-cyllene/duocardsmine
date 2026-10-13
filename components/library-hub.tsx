"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlignLeft,
  ChevronRight,
  Menu,
  Play,
  Plus,
  Search,
  Sparkles,
  Star,
} from "lucide-react";
import { useLanguage, type AppLanguage } from "@/components/language-provider";
import { LanguageFlag } from "@/components/language-flag";
import { t } from "@/lib/i18n";
import { APP_LANGUAGE_LABELS, appLanguageLabel } from "@/lib/language-labels";
import {
  LIBRARY_ARTICLES,
  LIBRARY_COURSES,
  LIBRARY_SETS,
  LIBRARY_VIDEOS,
  levelColor,
  youtubeThumb,
  type LibraryLevel,
  librarySubtitle,
  libraryTitle,
} from "@/lib/library-catalog";
import {
  readCustomArticles,
  readCustomVideos,
  readRecent,
  type RecentItem,
} from "@/lib/library-recent";
import { CardThumb } from "@/components/use-card-image";
import { createClient } from "@/lib/supabase/browser";
import { readHomeCache, readHomeCacheSync } from "@/lib/home-cache";

export type LibraryCardRow = {
  id: string;
  target: string;
  translation: string | null;
  example: string | null;
  image_url: string | null;
  created_at: string;
  updated_at?: string | null;
};

/** Client-only: read home cache after mount (never in useState — avoids SSR hydration mismatch). */
function seedMyCardsFromHome(): { cards: LibraryCardRow[]; count: number } {
  const home = readHomeCacheSync() || readHomeCache();
  if (!home?.cards?.length) return { cards: [], count: 0 };
  const top = home.cards[0];
  return {
    cards: [
      {
        id: top.id,
        target: top.target,
        translation: top.translation,
        example: top.example,
        image_url: top.image_url,
        created_at: top.created_at,
        updated_at: null,
      },
    ],
    count: home.cards.length,
  };
}

export type LibraryDeckRow = {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at?: string | null;
  card_count?: number;
};

/** Compact media card width — ~2.1 cards visible on a phone. */
const MEDIA_W = "w-[146px]";
const SET_W = "w-[136px]";
const COURSE_W = "w-[188px]";
const RECENT_W = "w-[118px]";

function SectionHeader({
  title,
  href,
  addHref,
  addLabel,
}: {
  title: string;
  href?: string;
  addHref?: string;
  addLabel?: string;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
      {href ? (
        <Link href={href} className="flex min-w-0 items-center gap-0.5 text-[16px] font-bold text-[#2F343A]">
          <span className="truncate">{title}</span>
          <ChevronRight size={17} className="shrink-0 text-[#B0B7C0]" />
        </Link>
      ) : (
        <h2 className="truncate text-[16px] font-bold text-[#2F343A]">{title}</h2>
      )}
      {addHref ? (
        <Link href={addHref} className="shrink-0 text-[13px] font-semibold text-[#00AEEF]">
          {addLabel || "+ Add"}
        </Link>
      ) : null}
    </div>
  );
}

function LevelBadge({ level }: { level: LibraryLevel }) {
  const tone = levelColor(level);
  return (
    <span
      className="absolute right-1.5 top-1.5 z-[1] max-w-[72%] truncate rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white shadow-sm"
      style={{ background: tone.bg }}
    >
      {tone.label}
    </span>
  );
}

function MetaLine({ rating, author }: { rating: number; author: string }) {
  return (
    <p className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] leading-4 text-[#8A9199]">
      <Star size={11} className="shrink-0 fill-[#FFC107] text-[#FFC107]" />
      <span className="shrink-0 font-semibold text-[#6B7280]">{rating}</span>
      <span className="shrink-0">·</span>
      <span className="truncate">by {author}</span>
    </p>
  );
}

function MediaShell({
  href,
  thumb,
  level,
  overlay,
  badge,
  title,
  rating,
  author,
}: {
  href: string;
  thumb: string;
  level: LibraryLevel;
  overlay: React.ReactNode;
  badge: React.ReactNode;
  title: string;
  rating: number;
  author: string;
}) {
  return (
    <Link href={href} className={`${MEDIA_W} shrink-0 snap-start`}>
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[12px] bg-[#E8EEF5] shadow-[0_1px_6px_rgba(15,23,42,0.08)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={thumb} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-black/5" />
        <LevelBadge level={level} />
        <div className="absolute inset-0 flex items-center justify-center">{overlay}</div>
        <div className="absolute bottom-1.5 right-1.5 max-w-[85%]">{badge}</div>
      </div>
      <div className="mt-1.5 min-h-[52px]">
        <p className="line-clamp-2 text-[12.5px] font-bold leading-[1.25] text-[#2F343A]">{title}</p>
        <MetaLine rating={rating} author={author} />
      </div>
    </Link>
  );
}

function HScroll({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-w-0 overflow-hidden">
      <div
        className="-mx-3 flex gap-2.5 overflow-x-auto overscroll-x-contain px-3 pb-0.5 scrollbar-none snap-x snap-mandatory"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        {children}
        <span className="w-0.5 shrink-0" aria-hidden />
      </div>
    </div>
  );
}

function PillBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 truncate rounded-md bg-black/55 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur-[1px]">
      {children}
    </span>
  );
}

export function LibraryHub({
  cards: initialCards = [],
  decks: initialDecks = [],
}: {
  cards?: LibraryCardRow[];
  decks?: LibraryDeckRow[];
}) {
  const { language, targetLanguage } = useLanguage();
  const [recent, setRecent] = useState<RecentItem[]>([]);
  const [customVideos, setCustomVideos] = useState(LIBRARY_VIDEOS);
  const [customArticles, setCustomArticles] = useState(LIBRARY_ARTICLES);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [cards, setCards] = useState<LibraryCardRow[]>(initialCards);
  const [decks, setDecks] = useState<LibraryDeckRow[]>(initialDecks);
  const [cardCount, setCardCount] = useState(initialCards.length);

  // Seed from home cache only after mount so SSR HTML matches the first client paint.
  useEffect(() => {
    if (initialCards.length) return;
    const seeded = seedMyCardsFromHome();
    if (!seeded.cards.length) return;
    setCards(seeded.cards);
    setCardCount(seeded.count);
  }, [initialCards.length]);

  useEffect(() => {
    setRecent(readRecent(10));
    const userVideos = readCustomVideos().map((item) => ({
      id: item.id,
      title: item.title,
      titleTr: item.title,
      youtubeId: item.youtubeId,
      duration: item.duration || "—",
      level: (item.level || "easy") as LibraryLevel,
      rating: 5,
      author: item.author || "You",
      description: "",
      descriptionTr: "",
      descriptionKu: "",
    }));
    const userArticles = readCustomArticles().map((item) => ({
      id: item.id,
      title: item.title,
      titleTr: item.title,
      url: item.url,
      readMinutes: item.readMinutes || 5,
      level: (item.level || "moderate") as LibraryLevel,
      rating: 5,
      author: item.author || "You",
      cover: item.cover || "https://images.unsplash.com/photo-1456513080800-fbf7e7f0c47a?w=640&q=80",
      description: "",
      descriptionTr: "",
      descriptionKu: "",
    }));
    setCustomVideos([...userVideos, ...LIBRARY_VIDEOS]);
    setCustomArticles([...userArticles, ...LIBRARY_ARTICLES]);
  }, []);

  // Light client fetch — page shell paints instantly; hub fills My cards / decks after.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user || cancelled) return;

        const [coverRes, countRes, decksRes] = await Promise.all([
          supabase
            .from("cards")
            .select("id,target,translation,example,image_url,created_at,updated_at")
            .order("updated_at", { ascending: false })
            .limit(1),
          supabase.from("cards").select("id", { count: "exact", head: true }),
          supabase
            .from("decks")
            .select("id,name,description,created_at,updated_at")
            .is("archived_at", null)
            .order("updated_at", { ascending: false })
            .limit(50),
        ]);

        if (cancelled) return;

        let cover = coverRes.data || [];
        if (!cover.length) {
          const fallback = await supabase
            .from("cards")
            .select("id,target,translation,example,created_at")
            .order("created_at", { ascending: false })
            .limit(1);
          cover = (fallback.data || []).map((card) => ({
            ...card,
            image_url: null,
            updated_at: null,
          }));
        }

        setCards(cover);
        setCardCount(countRes.count ?? cover.length);
        setDecks(
          (decksRes.data || []).map((deck) => ({
            ...deck,
            card_count: 0,
          })),
        );
      } catch {
        /* keep empty sets — catalog still works */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const mySet = useMemo(
    () => ({
      id: "my-cards",
      title: t(language, "myCards"),
      count: cardCount,
      coverCard: cards[0] || null,
    }),
    [cardCount, cards, language],
  );

  const deckSets = useMemo(
    () =>
      decks.map((deck) => ({
        id: deck.id,
        title: deck.name,
        count: deck.card_count ?? 0,
      })),
    [decks],
  );

  const q = query.trim().toLowerCase();
  const videos = q
    ? customVideos.filter((v) => `${v.title} ${v.titleTr} ${v.author}`.toLowerCase().includes(q))
    : customVideos;
  const articles = q
    ? customArticles.filter((a) => `${a.title} ${a.titleTr} ${a.author}`.toLowerCase().includes(q))
    : customArticles;
  const courses = q
    ? LIBRARY_COURSES.filter((c) => `${c.title} ${c.titleTr}`.toLowerCase().includes(q))
    : LIBRARY_COURSES;
  const sets = q
    ? LIBRARY_SETS.filter((s) => `${s.title} ${s.titleTr}`.toLowerCase().includes(q))
    : LIBRARY_SETS;

  const langName = appLanguageLabel(targetLanguage as AppLanguage, language).toUpperCase();

  return (
    <div className="min-w-0 max-w-full space-y-5 overflow-x-hidden pb-5">
      <header className="flex items-center justify-between px-0.5">
        <button
          type="button"
          aria-label="Search"
          onClick={() => setSearchOpen((v) => !v)}
          className="flex h-10 w-10 items-center justify-center rounded-full text-[#555] transition active:bg-white"
        >
          <Search size={21} strokeWidth={2} />
        </button>
        <Link
          href="/settings/languages"
          className="flex min-h-10 min-w-[7.5rem] items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-[12.5px] font-bold tracking-wide text-[#2F343A] transition active:bg-white"
          suppressHydrationWarning
        >
          <LanguageFlag
            flag={APP_LANGUAGE_LABELS[targetLanguage as AppLanguage]?.flag || "🏳️"}
            alt={langName}
            size={15}
          />
          <span suppressHydrationWarning>{langName}</span>
          <span className="text-[#999]">▾</span>
        </Link>
        <Link
          href="/profile"
          aria-label="Menu"
          className="flex h-10 w-10 items-center justify-center rounded-full text-[#555] transition active:bg-white"
        >
          <Menu size={21} />
        </Link>
      </header>

      {searchOpen ? (
        <div className="rounded-[12px] bg-white px-3.5 py-2.5 shadow-[0_1px_6px_rgba(15,23,42,0.06)]">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(language, "librarySearchPlaceholder")}
            className="w-full bg-transparent text-[15px] outline-none placeholder:text-[#AAA]"
            autoFocus
          />
        </div>
      ) : null}

      {recent.length > 0 ? (
        <section className="min-w-0">
          <SectionHeader title={t(language, "lastOpened")} />
          <HScroll>
            {recent.map((item) => (
              <Link
                key={`${item.kind}-${item.id}`}
                href={
                  item.kind === "video"
                    ? `/library/videos/${item.id}`
                    : item.kind === "article"
                      ? `/library/articles/${item.id}`
                      : item.kind === "course"
                        ? `/library/courses/${item.id}`
                        : item.kind === "set"
                          ? `/library/sets/${item.id}`
                          : "/library/sets/my-cards"
                }
                className={`${RECENT_W} shrink-0 snap-start`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[10px] bg-[#E8EEF5] shadow-[0_1px_5px_rgba(15,23,42,0.07)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.thumb} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
                  <div className="absolute inset-0 bg-black/10" />
                </div>
                <p className="mt-1.5 line-clamp-2 min-h-[32px] text-[11.5px] font-semibold leading-[1.25] text-[#2F343A]">
                  {item.title}
                </p>
              </Link>
            ))}
          </HScroll>
        </section>
      ) : null}

      <section className="min-w-0">
        <SectionHeader title={t(language, "courses")} href="/library/courses" />
        <HScroll>
          {courses.map((course) => (
            <Link key={course.id} href={`/library/courses/${course.id}`} className={`${COURSE_W} shrink-0 snap-start`}>
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[12px] bg-[#E8EEF5] shadow-[0_1px_6px_rgba(15,23,42,0.08)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={course.cover} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent" />
                <LevelBadge level={course.level} />
                <div className="absolute inset-x-2.5 bottom-2">
                  <p className="line-clamp-2 text-[13px] font-bold leading-[1.2] text-white">
                    {libraryTitle(language, course)}
                  </p>
                </div>
              </div>
              <p className="mt-1.5 truncate text-[11.5px] text-[#8A9199]">
                {librarySubtitle(language, course)}
              </p>
              <MetaLine rating={course.rating} author={course.author} />
            </Link>
          ))}
        </HScroll>
      </section>

      <section className="min-w-0">
        <SectionHeader
          title={t(language, "setsOfCards")}
          href="/library/sets"
          addHref="/library/create?tab=set"
          addLabel={t(language, "addPlus")}
        />
        <HScroll>
          <Link href="/library/sets/my-cards" className={`${SET_W} shrink-0 snap-start`}>
            <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-[12px] bg-gradient-to-br from-[#E3F2FD] to-[#BBDEFB] shadow-[0_1px_6px_rgba(15,23,42,0.08)]">
              {mySet.coverCard ? (
                <div className="relative h-14 w-14 overflow-hidden rounded-2xl bg-white shadow-md">
                  <CardThumb
                    target={mySet.coverCard.target}
                    stored={mySet.coverCard.image_url}
                    meaningHint={mySet.coverCard.translation}
                  />
                </div>
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-xl shadow-md">📚</div>
              )}
              <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                {mySet.count}
              </span>
            </div>
            <div className="mt-1.5 min-h-[44px]">
              <p className="line-clamp-2 text-[12.5px] font-bold leading-[1.25] text-[#2F343A]">{mySet.title}</p>
              <p className="mt-0.5 truncate text-[11px] text-[#8A9199]">
                {mySet.count} {t(language, "cardsCount")} · by You
              </p>
            </div>
          </Link>

          {deckSets.map((deck) => (
            <Link key={deck.id} href={`/library/sets/deck-${deck.id}`} className={`${SET_W} shrink-0 snap-start`}>
              <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-[12px] bg-gradient-to-br from-[#F3E5F5] to-[#E1BEE7] shadow-[0_1px_6px_rgba(15,23,42,0.08)]">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-xl shadow-md">🗂️</div>
                <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                  {deck.count}
                </span>
              </div>
              <div className="mt-1.5 min-h-[44px]">
                <p className="line-clamp-2 text-[12.5px] font-bold leading-[1.25] text-[#2F343A]">{deck.title}</p>
                <p className="mt-0.5 truncate text-[11px] text-[#8A9199]">
                  {deck.count} {t(language, "cardsCount")} · by You
                </p>
              </div>
            </Link>
          ))}

          {sets.map((set) => (
            <Link key={set.id} href={`/library/sets/${set.id}`} className={`${SET_W} shrink-0 snap-start`}>
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[12px] bg-[#E8EEF5] shadow-[0_1px_6px_rgba(15,23,42,0.08)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={set.cover} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
                <LevelBadge level={set.level} />
                <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/55 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                  {set.words.length}
                </span>
              </div>
              <div className="mt-1.5 min-h-[52px]">
                <p className="line-clamp-2 text-[12.5px] font-bold leading-[1.25] text-[#2F343A]">
                  {libraryTitle(language, set)}
                </p>
                <MetaLine rating={set.rating} author={set.author} />
              </div>
            </Link>
          ))}
        </HScroll>
      </section>

      <section className="min-w-0">
        <SectionHeader
          title={t(language, "videos")}
          href="/library/videos"
          addHref="/library/create?tab=video"
          addLabel={t(language, "addPlus")}
        />
        <HScroll>
          {videos.map((video) => (
            <MediaShell
              key={video.id}
              href={`/library/videos/${video.id}`}
              thumb={youtubeThumb(video.youtubeId)}
              level={video.level}
              title={libraryTitle(language, video)}
              rating={video.rating}
              author={video.author}
              overlay={
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-[2px]">
                  <Play size={16} fill="white" className="ml-0.5" />
                </span>
              }
              badge={
                <PillBadge>
                  <Play size={8} fill="white" className="shrink-0" />
                  <span className="truncate">{video.duration}</span>
                </PillBadge>
              }
            />
          ))}
        </HScroll>
      </section>

      <section className="min-w-0">
        <SectionHeader
          title={t(language, "articles")}
          href="/library/articles"
          addHref="/library/create?tab=article"
          addLabel={t(language, "addPlus")}
        />
        <HScroll>
          {articles.map((article) => (
            <MediaShell
              key={article.id}
              href={`/library/articles/${article.id}`}
              thumb={article.cover}
              level={article.level}
              title={libraryTitle(language, article)}
              rating={article.rating}
              author={article.author}
              overlay={
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-[2px]">
                  <AlignLeft size={16} />
                </span>
              }
              badge={
                <PillBadge>
                  <AlignLeft size={8} className="shrink-0" />
                  <span className="truncate">{article.readMinutes} min</span>
                </PillBadge>
              }
            />
          ))}
        </HScroll>
      </section>

      <Link
        href="/library/create"
        className="flex items-center gap-3.5 rounded-[14px] border border-[#E8EDF2] bg-white px-3.5 py-3.5 shadow-[0_1px_6px_rgba(15,23,42,0.04)] transition active:scale-[.99]"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#00AEEF] text-white shadow-md">
          <Plus size={24} strokeWidth={2.5} />
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-bold text-[#2F343A]">
            {t(language, "createOrImport")}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[12.5px] text-[#8A9199]">
            {t(language, "createOrImportAi")}
            <span className="inline-flex items-center gap-0.5 font-semibold text-[#00AEEF]">
              AI <Sparkles size={12} className="text-[#26C6DA]" />
            </span>
          </span>
        </span>
      </Link>
    </div>
  );
}
