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
import { useLanguage } from "@/components/language-provider";
import {
  LIBRARY_ARTICLES,
  LIBRARY_COURSES,
  LIBRARY_SETS,
  LIBRARY_VIDEOS,
  levelColor,
  youtubeThumb,
  type LibraryLevel,
} from "@/lib/library-catalog";
import {
  readCustomArticles,
  readCustomVideos,
  readRecent,
  type RecentItem,
} from "@/lib/library-recent";
import { CardThumb } from "@/components/use-card-image";

export type LibraryCardRow = {
  id: string;
  target: string;
  translation: string | null;
  example: string | null;
  image_url: string | null;
  created_at: string;
  updated_at?: string | null;
};

export type LibraryDeckRow = {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at?: string | null;
  card_count?: number;
};

const FLAG: Record<string, string> = {
  en: "🇬🇧",
  tr: "🇹🇷",
  de: "🇩🇪",
  es: "🇪🇸",
  fr: "🇫🇷",
};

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
    <div className="mb-2.5 flex items-center justify-between px-0.5">
      {href ? (
        <Link href={href} className="flex items-center gap-0.5 text-[17px] font-bold text-[#333]">
          {title}
          <ChevronRight size={18} className="text-[#999]" />
        </Link>
      ) : (
        <h2 className="text-[17px] font-bold text-[#333]">{title}</h2>
      )}
      {addHref ? (
        <Link href={addHref} className="text-[14px] font-semibold text-[#00AEEF]">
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
      className="absolute right-2 top-2 z-[1] rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm"
      style={{ background: tone.bg }}
    >
      {tone.label}
    </span>
  );
}

function MetaLine({ rating, author }: { rating: number; author: string }) {
  return (
    <p className="mt-1 flex items-center gap-1 text-[12px] text-[#888]">
      <Star size={12} className="fill-[#FFC107] text-[#FFC107]" />
      <span className="font-semibold text-[#666]">{rating}</span>
      <span>·</span>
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
    <Link href={href} className="w-[168px] shrink-0 snap-start">
      <div className="relative aspect-[4/3] overflow-hidden rounded-[14px] bg-[#E8EEF5] shadow-[0_2px_10px_rgba(0,0,0,.08)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10" />
        <LevelBadge level={level} />
        <div className="absolute inset-0 flex items-center justify-center">{overlay}</div>
        <div className="absolute bottom-2 right-2">{badge}</div>
      </div>
      <p className="mt-2 line-clamp-2 text-[13px] font-bold leading-4 text-[#333]">{title}</p>
      <MetaLine rating={rating} author={author} />
    </Link>
  );
}

function HScroll({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-3 flex gap-3 overflow-x-auto px-3 pb-1 pt-0.5 scrollbar-none snap-x snap-mandatory">
      {children}
    </div>
  );
}

export function LibraryHub({
  cards,
  decks,
}: {
  cards: LibraryCardRow[];
  decks: LibraryDeckRow[];
}) {
  const { language, targetLanguage } = useLanguage();
  const tr = language === "tr";
  const [recent, setRecent] = useState<RecentItem[]>([]);
  const [customVideos, setCustomVideos] = useState(LIBRARY_VIDEOS);
  const [customArticles, setCustomArticles] = useState(LIBRARY_ARTICLES);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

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
    }));
    setCustomVideos([...userVideos, ...LIBRARY_VIDEOS]);
    setCustomArticles([...userArticles, ...LIBRARY_ARTICLES]);
  }, []);

  const mySet = useMemo(
    () => ({
      id: "my-cards",
      title: tr ? "Kartlarım" : "My cards",
      count: cards.length,
      coverCard: cards[0] || null,
      updated: cards[0]?.updated_at || cards[0]?.created_at || null,
    }),
    [cards, tr],
  );

  const deckSets = useMemo(
    () =>
      decks.map((deck) => ({
        id: deck.id,
        title: deck.name,
        count: deck.card_count ?? 0,
        description: deck.description,
        updated: deck.updated_at || deck.created_at,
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

  const langName =
    targetLanguage === "en"
      ? "ENGLISH"
      : targetLanguage === "tr"
        ? "TURKISH"
        : targetLanguage === "de"
          ? "GERMAN"
          : targetLanguage === "es"
            ? "SPANISH"
            : "FRENCH";

  return (
    <div className="space-y-5 pb-4">
      <header className="relative flex items-center justify-between px-0.5 pt-0.5">
        <button
          type="button"
          aria-label="Search"
          onClick={() => setSearchOpen((v) => !v)}
          className="flex h-10 w-10 items-center justify-center rounded-full text-[#555] transition active:bg-white"
        >
          <Search size={22} strokeWidth={2} />
        </button>
        <Link
          href="/settings/languages"
          className="flex items-center gap-1.5 rounded-full px-2 py-1.5 text-[13px] font-bold tracking-wide text-[#333] transition active:bg-white"
        >
          <span className="text-[16px] leading-none">{FLAG[targetLanguage] || "🇬🇧"}</span>
          {langName}
          <span className="text-[#999]">▾</span>
        </Link>
        <Link
          href="/profile"
          aria-label="Menu"
          className="flex h-10 w-10 items-center justify-center rounded-full text-[#555] transition active:bg-white"
        >
          <Menu size={22} />
        </Link>
      </header>

      {searchOpen ? (
        <div className="rounded-[14px] bg-white px-3.5 py-2.5 shadow-soft">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr ? "Videolar, makaleler, setler…" : "Videos, articles, sets…"}
            className="w-full bg-transparent text-[15px] outline-none placeholder:text-[#AAA]"
            autoFocus
          />
        </div>
      ) : null}

      {recent.length > 0 ? (
        <section>
          <SectionHeader title={tr ? "Son açılanlar" : "Last opened"} />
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
                className="w-[132px] shrink-0 snap-start"
              >
                <div className="relative aspect-[4/3] overflow-hidden rounded-[12px] bg-[#E8EEF5] shadow-[0_2px_8px_rgba(0,0,0,.07)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
                  <div className="absolute inset-0 bg-black/15" />
                </div>
                <p className="mt-1.5 line-clamp-2 text-[12px] font-semibold leading-4 text-[#333]">{item.title}</p>
                {item.meta ? <p className="mt-0.5 text-[11px] text-[#999]">{item.meta}</p> : null}
              </Link>
            ))}
          </HScroll>
        </section>
      ) : null}

      <section>
        <SectionHeader title={tr ? "Kurslar" : "Courses"} href="/library/courses" />
        <HScroll>
          {courses.map((course) => (
            <Link key={course.id} href={`/library/courses/${course.id}`} className="w-[200px] shrink-0 snap-start">
              <div className="relative aspect-[16/10] overflow-hidden rounded-[14px] bg-[#E8EEF5] shadow-[0_2px_10px_rgba(0,0,0,.08)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={course.cover} alt="" className="h-full w-full object-cover" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
                <LevelBadge level={course.level} />
                <div className="absolute bottom-2.5 left-2.5 right-2.5">
                  <p className="line-clamp-2 text-[14px] font-bold leading-4 text-white">
                    {tr ? course.titleTr : course.title}
                  </p>
                </div>
              </div>
              <p className="mt-2 text-[12px] text-[#777]">
                {tr ? course.subtitleTr : course.subtitle}
              </p>
              <MetaLine rating={course.rating} author={course.author} />
            </Link>
          ))}
        </HScroll>
      </section>

      <section>
        <SectionHeader
          title={tr ? "Kart setleri" : "Sets of cards"}
          href="/library/sets"
          addHref="/library/create?tab=set"
          addLabel={tr ? "+ Ekle" : "+ Add"}
        />
        <HScroll>
          <Link href="/library/sets/my-cards" className="w-[156px] shrink-0 snap-start">
            <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[14px] bg-gradient-to-br from-[#E3F2FD] to-[#BBDEFB] shadow-[0_2px_10px_rgba(0,0,0,.08)]">
              {mySet.coverCard ? (
                <div className="relative h-16 w-16 overflow-hidden rounded-2xl bg-white shadow-md">
                  <CardThumb target={mySet.coverCard.target} stored={mySet.coverCard.image_url} />
                </div>
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-2xl shadow-md">📚</div>
              )}
              <span className="absolute bottom-2 right-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {mySet.count}
              </span>
            </div>
            <p className="mt-2 line-clamp-2 text-[13px] font-bold leading-4 text-[#333]">{mySet.title}</p>
            <p className="mt-1 text-[12px] text-[#888]">
              {mySet.count} {tr ? "kart" : "cards"} · by You
            </p>
          </Link>

          {deckSets.map((deck) => (
            <Link key={deck.id} href={`/library/sets/deck-${deck.id}`} className="w-[156px] shrink-0 snap-start">
              <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[14px] bg-gradient-to-br from-[#F3E5F5] to-[#E1BEE7] shadow-[0_2px_10px_rgba(0,0,0,.08)]">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-2xl shadow-md">🗂️</div>
                <span className="absolute bottom-2 right-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {deck.count}
                </span>
              </div>
              <p className="mt-2 line-clamp-2 text-[13px] font-bold leading-4 text-[#333]">{deck.title}</p>
              <p className="mt-1 text-[12px] text-[#888]">
                {deck.count} {tr ? "kart" : "cards"} · by You
              </p>
            </Link>
          ))}

          {sets.map((set) => (
            <Link key={set.id} href={`/library/sets/${set.id}`} className="w-[156px] shrink-0 snap-start">
              <div className="relative aspect-[4/3] overflow-hidden rounded-[14px] bg-[#E8EEF5] shadow-[0_2px_10px_rgba(0,0,0,.08)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={set.cover} alt="" className="h-full w-full object-cover" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                <LevelBadge level={set.level} />
                <span className="absolute bottom-2 right-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {set.words.length}
                </span>
              </div>
              <p className="mt-2 line-clamp-2 text-[13px] font-bold leading-4 text-[#333]">
                {tr ? set.titleTr : set.title}
              </p>
              <MetaLine rating={set.rating} author={set.author} />
            </Link>
          ))}
        </HScroll>
      </section>

      <section>
        <SectionHeader
          title={tr ? "Videolar" : "Videos"}
          href="/library/videos"
          addHref="/library/create?tab=video"
          addLabel={tr ? "+ Ekle" : "+ Add"}
        />
        <HScroll>
          {videos.map((video) => (
            <MediaShell
              key={video.id}
              href={`/library/videos/${video.id}`}
              thumb={youtubeThumb(video.youtubeId)}
              level={video.level}
              title={tr ? video.titleTr : video.title}
              rating={video.rating}
              author={video.author}
              overlay={
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-[2px]">
                  <Play size={20} fill="white" className="ml-0.5" />
                </span>
              }
              badge={
                <span className="inline-flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  <Play size={9} fill="white" />
                  {video.duration}
                </span>
              }
            />
          ))}
        </HScroll>
      </section>

      <section>
        <SectionHeader
          title={tr ? "Makaleler" : "Articles"}
          href="/library/articles"
          addHref="/library/create?tab=article"
          addLabel={tr ? "+ Ekle" : "+ Add"}
        />
        <HScroll>
          {articles.map((article) => (
            <MediaShell
              key={article.id}
              href={`/library/articles/${article.id}`}
              thumb={article.cover}
              level={article.level}
              title={tr ? article.titleTr : article.title}
              rating={article.rating}
              author={article.author}
              overlay={
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-[2px]">
                  <AlignLeft size={20} />
                </span>
              }
              badge={
                <span className="inline-flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  <AlignLeft size={9} />
                  {article.readMinutes} min
                </span>
              }
            />
          ))}
        </HScroll>
      </section>

      <Link
        href="/library/create"
        className="flex items-center gap-4 rounded-[16px] border border-[#E6EBF0] bg-white px-4 py-4 shadow-[0_2px_10px_rgba(0,0,0,.04)] transition active:scale-[.99]"
      >
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#00AEEF] text-white shadow-md">
          <Plus size={28} strokeWidth={2.5} />
        </span>
        <span className="min-w-0">
          <span className="block text-[16px] font-bold text-[#333]">
            {tr ? "Oluştur veya içe aktar" : "Create or import"}
          </span>
          <span className="mt-0.5 flex items-center gap-1 text-[13px] text-[#777]">
            {tr ? "Elle, veya AI ile üret" : "Manually, or generate with"}
            <span className="inline-flex items-center gap-0.5 font-semibold text-[#00AEEF]">
              AI <Sparkles size={13} className="text-[#26C6DA]" />
            </span>
          </span>
        </span>
      </Link>
    </div>
  );
}
