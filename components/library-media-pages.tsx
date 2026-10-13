"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, Play, Star } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t, tFill } from "@/lib/i18n";
import {
  getArticle,
  getCourse,
  getSet,
  getVideo,
  LIBRARY_ARTICLES,
  LIBRARY_COURSES,
  LIBRARY_SETS,
  LIBRARY_VIDEOS,
  levelColor,
  youtubeThumb,
  type LibraryArticle,
  type LibraryVideo,
  libraryDescription,
  librarySubtitle,
  libraryTitle,
} from "@/lib/library-catalog";
import {
  parseYoutubeId,
  pushRecent,
  readCustomArticles,
  readCustomVideos,
  saveCustomArticle,
  saveCustomVideo,
  type CustomArticle,
  type CustomVideo,
} from "@/lib/library-recent";
import { LibraryList } from "@/components/library-list";
import { createClient } from "@/lib/supabase/browser";
import { assertCanAddCard } from "@/lib/plan-gate";
import { FREE_TO_LEARN_LIMIT } from "@/lib/plan-limits";
import { isStudyLanguageReady } from "@/lib/study-language-support";

function resolveVideo(id: string): LibraryVideo | null {
  const curated = getVideo(id);
  if (curated) return curated;
  const custom = readCustomVideos().find((item) => item.id === id);
  if (!custom) return null;
  return {
    id: custom.id,
    title: custom.title,
    titleTr: custom.title,
    youtubeId: custom.youtubeId,
    duration: custom.duration || "—",
    level: custom.level || "easy",
    rating: 5,
    author: custom.author || "You",
    description: "",
    descriptionTr: "",
    descriptionKu: "",
  };
}

function resolveArticle(id: string): LibraryArticle | null {
  const curated = getArticle(id);
  if (curated) return curated;
  const custom = readCustomArticles().find((item) => item.id === id);
  if (!custom) return null;
  return {
    id: custom.id,
    title: custom.title,
    titleTr: custom.title,
    url: custom.url,
    readMinutes: custom.readMinutes || 5,
    level: custom.level || "moderate",
    rating: 5,
    author: custom.author || "You",
    cover: custom.cover || "https://images.unsplash.com/photo-1456513080800-fbf7e7f0c47a?w=640&q=80",
    description: "",
    descriptionTr: "",
    descriptionKu: "",
  };
}

export function LibraryVideoPage({ id }: { id: string }) {
  const { language } = useLanguage();
  const [video, setVideo] = useState<LibraryVideo | null>(null);

  useEffect(() => {
    const item = resolveVideo(id);
    setVideo(item);
    if (item) {
      pushRecent({
        kind: "video",
        id: item.id,
        title: libraryTitle(language, item),
        thumb: youtubeThumb(item.youtubeId),
        meta: item.duration,
      });
    }
  }, [id, language]);

  if (!video) {
    return (
      <div className="space-y-4 px-1 py-6">
        <Link href="/library" className="text-sm font-semibold text-accent">← Library</Link>
        <p className="text-muted">{t(language, "videoNotFound")}</p>
      </div>
    );
  }

  const tone = levelColor(video.level);

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center gap-3">
        <Link href="/library" className="text-[#555]"><ArrowLeft size={22} /></Link>
        <h1 className="truncate text-[16px] font-bold text-[#333]">{t(language, "video")}</h1>
      </header>

      <div className="overflow-hidden rounded-[16px] bg-black shadow-soft">
        <div className="aspect-video w-full">
          <iframe
            title={video.title}
            src={`https://www.youtube-nocookie.com/embed/${video.youtubeId}?rel=0`}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      </div>

      <div className="rounded-[16px] bg-white p-4 shadow-soft">
        <div className="mb-2 flex items-center gap-2">
          <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase text-white" style={{ background: tone.bg }}>
            {tone.label}
          </span>
          <span className="text-[12px] text-[#888]">{video.duration}</span>
        </div>
        <h2 className="text-[18px] font-bold leading-6 text-[#333]">{libraryTitle(language, video)}</h2>
        <p className="mt-1 flex items-center gap-1 text-[13px] text-[#777]">
          <Star size={13} className="fill-[#FFC107] text-[#FFC107]" />
          {video.rating} · by {video.author}
        </p>
        {libraryDescription(language, video) ? (
          <p className="mt-3 text-[14px] leading-6 text-[#555]">{libraryDescription(language, video)}</p>
        ) : null}
        <a
          href={`https://www.youtube.com/watch?v=${video.youtubeId}`}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#00AEEF]"
        >
          YouTube <ExternalLink size={14} />
        </a>
      </div>
    </div>
  );
}

export function LibraryArticlePage({ id }: { id: string }) {
  const { language } = useLanguage();
  const [article, setArticle] = useState<LibraryArticle | null>(null);

  useEffect(() => {
    const item = resolveArticle(id);
    setArticle(item);
    if (item) {
      pushRecent({
        kind: "article",
        id: item.id,
        title: libraryTitle(language, item),
        thumb: item.cover,
        meta: `${item.readMinutes} min`,
      });
    }
  }, [id, language]);

  if (!article) {
    return (
      <div className="space-y-4 px-1 py-6">
        <Link href="/library" className="text-sm font-semibold text-accent">← Library</Link>
        <p className="text-muted">{t(language, "articleNotFound")}</p>
      </div>
    );
  }

  const tone = levelColor(article.level);

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center gap-3">
        <Link href="/library" className="text-[#555]"><ArrowLeft size={22} /></Link>
        <h1 className="truncate text-[16px] font-bold text-[#333]">{t(language, "article")}</h1>
      </header>

      <div className="overflow-hidden rounded-[16px] bg-white shadow-soft">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={article.cover} alt="" className="aspect-[16/9] w-full object-cover" />
        <div className="p-4">
          <div className="mb-2 flex items-center gap-2">
            <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase text-white" style={{ background: tone.bg }}>
              {tone.label}
            </span>
            <span className="text-[12px] text-[#888]">{article.readMinutes} min</span>
          </div>
          <h2 className="text-[18px] font-bold leading-6 text-[#333]">{libraryTitle(language, article)}</h2>
          <p className="mt-1 flex items-center gap-1 text-[13px] text-[#777]">
            <Star size={13} className="fill-[#FFC107] text-[#FFC107]" />
            {article.rating} · by {article.author}
          </p>
          {libraryDescription(language, article) ? (
            <p className="mt-3 text-[14px] leading-6 text-[#555]">{libraryDescription(language, article)}</p>
          ) : null}
          <a
            href={article.url}
            target="_blank"
            rel="noreferrer"
            className="duo-btn mt-5"
          >
            {t(language, "openArticle")}
          </a>
        </div>
      </div>
    </div>
  );
}

export function LibraryCoursePage({ id }: { id: string }) {
  const { language } = useLanguage();
  const course = getCourse(id);

  useEffect(() => {
    if (!course) return;
    pushRecent({
      kind: "course",
      id: course.id,
      title: libraryTitle(language, course),
      thumb: course.cover,
      meta: librarySubtitle(language, course),
    });
  }, [course, language]);

  if (!course) {
    return <p className="p-4 text-muted">{t(language, "courseNotFound")}</p>;
  }

  const videos = course.videoIds.map(getVideo).filter(Boolean) as LibraryVideo[];
  const articles = course.articleIds.map(getArticle).filter(Boolean) as LibraryArticle[];
  const set = course.setId ? getSet(course.setId) : null;

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center gap-3">
        <Link href="/library" className="text-[#555]"><ArrowLeft size={22} /></Link>
        <h1 className="truncate text-[16px] font-bold text-[#333]">{t(language, "course")}</h1>
      </header>

      <div className="overflow-hidden rounded-[16px] bg-white shadow-soft">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={course.cover} alt="" className="aspect-[16/9] w-full object-cover" />
        <div className="p-4">
          <h2 className="text-[20px] font-bold text-[#333]">{libraryTitle(language, course)}</h2>
          <p className="mt-1 text-[13px] text-[#777]">{librarySubtitle(language, course)}</p>
          <p className="mt-2 flex items-center gap-1 text-[13px] text-[#777]">
            <Star size={13} className="fill-[#FFC107] text-[#FFC107]" />
            {course.rating} · by {course.author}
          </p>
        </div>
      </div>

      {videos.length ? (
        <section className="space-y-2">
          <h3 className="px-1 text-[15px] font-bold text-[#333]">{t(language, "videos")}</h3>
          {videos.map((video) => (
            <Link key={video.id} href={`/library/videos/${video.id}`} className="flex gap-3 rounded-[14px] bg-white p-2.5 shadow-soft">
              <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-[#E8EEF5]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={youtubeThumb(video.youtubeId)} alt="" className="h-full w-full object-cover" />
                <span className="absolute inset-0 flex items-center justify-center"><Play size={16} className="text-white" fill="white" /></span>
              </div>
              <div className="min-w-0">
                <p className="line-clamp-2 text-[13px] font-semibold text-[#333]">{libraryTitle(language, video)}</p>
                <p className="mt-1 text-[11px] text-[#888]">{video.duration} · {video.author}</p>
              </div>
            </Link>
          ))}
        </section>
      ) : null}

      {articles.length ? (
        <section className="space-y-2">
          <h3 className="px-1 text-[15px] font-bold text-[#333]">{t(language, "articles")}</h3>
          {articles.map((article) => (
            <Link key={article.id} href={`/library/articles/${article.id}`} className="flex gap-3 rounded-[14px] bg-white p-2.5 shadow-soft">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={article.cover} alt="" className="h-16 w-24 shrink-0 rounded-lg object-cover" />
              <div className="min-w-0">
                <p className="line-clamp-2 text-[13px] font-semibold text-[#333]">{libraryTitle(language, article)}</p>
                <p className="mt-1 text-[11px] text-[#888]">{article.readMinutes} min · {article.author}</p>
              </div>
            </Link>
          ))}
        </section>
      ) : null}

      {set ? (
        <Link href={`/library/sets/${set.id}`} className="block rounded-[14px] bg-white p-4 shadow-soft">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-[#00AEEF]">{t(language, "cardSet")}</p>
          <p className="mt-1 text-[15px] font-bold text-[#333]">{libraryTitle(language, set)}</p>
          <p className="mt-0.5 text-[12px] text-[#888]">{set.words.length} {t(language, "words")}</p>
        </Link>
      ) : null}
    </div>
  );
}

function normalizeTarget(value: string) {
  return value
    .normalize("NFKC")
    .trim()
    .toLocaleLowerCase("en-US")
    .replace(/[.,!?;:]+$/g, "")
    .replace(/\s+/g, " ");
}

export function LibrarySetPage({
  id,
  userCards = [],
}: {
  id: string;
  userCards?: Array<{
    id: string;
    target: string;
    translation: string | null;
    example: string | null;
    image_url: string | null;
    created_at: string;
  }>;
}) {
  const { language, targetLanguage } = useLanguage();
  const router = useRouter();
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState("");

  const isMyCards = id === "my-cards";
  const isDeck = id.startsWith("deck-");
  const curated = !isMyCards && !isDeck ? getSet(id) : null;

  useEffect(() => {
    if (isMyCards || isDeck) {
      pushRecent({
        kind: isDeck ? "set" : "cards",
        id,
        title: isMyCards ? t(language, "myCards") : t(language, "mySet"),
        thumb: "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=640&q=80",
        meta: `${userCards.length} cards`,
      });
      return;
    }
    if (curated) {
      pushRecent({
        kind: "set",
        id: curated.id,
        title: libraryTitle(language, curated),
        thumb: curated.cover,
        meta: `${curated.words.length} words`,
      });
    }
  }, [curated, id, isDeck, isMyCards, language, userCards.length]);

  async function importSet() {
    if (!curated || importing) return;
    setImporting(true);
    setMessage("");
    try {
      if (!isStudyLanguageReady(targetLanguage)) {
        throw new Error(t(language, "studyLangSoonHint"));
      }
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error(t(language, "signInRequired"));

      const { plan, toLearn } = await assertCanAddCard(
        supabase,
        user.id,
        user.email,
        language,
      );

      const { data: existing } = await supabase
        .from("cards")
        .select("normalized_target")
        .eq("user_id", user.id)
        .is("deck_id", null);
      const keys = new Set((existing || []).map((row) => row.normalized_target));

      let toInsert = curated.words
        .map((word) => ({
          user_id: user.id,
          target: word.target,
          normalized_target: normalizeTarget(word.target),
          translation: word.translation,
          example: word.example || null,
          source: `library-set:${curated.id}`,
        }))
        .filter((word) => word.normalized_target && !keys.has(word.normalized_target));

      if (plan === "FREE") {
        toInsert = toInsert.slice(0, Math.max(0, FREE_TO_LEARN_LIMIT - toLearn));
      }

      if (!toInsert.length) {
        setMessage(t(language, "setAlreadyInCards"));
        return;
      }

      const { data: created, error } = await supabase.from("cards").insert(toInsert).select("id");
      if (error || !created?.length) throw new Error(error?.message || "Import failed");

      await supabase.from("card_progress").insert(
        created.map((card) => ({
          card_id: card.id,
          user_id: user.id,
          state: "NEW",
          review_box: 0,
        })),
      );

      setMessage(`${tFill(language, "cardsImported", { n: created.length })}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  if (isMyCards || isDeck) {
    return (
      <div className="space-y-4 pb-6">
        <header className="flex items-center gap-3">
          <Link href="/library" className="text-[#555]"><ArrowLeft size={22} /></Link>
          <h1 className="text-[16px] font-bold text-[#333]">
            {isMyCards ? t(language, "myCards") : t(language, "mySet")}
          </h1>
        </header>
        <LibraryList cards={userCards} />
      </div>
    );
  }

  if (!curated) {
    return (
      <div className="space-y-4 px-1 py-6">
        <Link href="/library" className="text-sm font-semibold text-accent">← Library</Link>
        <p className="text-muted">{t(language, "setNotFound")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center gap-3">
        <Link href="/library" className="text-[#555]"><ArrowLeft size={22} /></Link>
        <h1 className="truncate text-[16px] font-bold text-[#333]">{t(language, "cardSet")}</h1>
      </header>

      <div className="overflow-hidden rounded-[16px] bg-white shadow-soft">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={curated.cover} alt="" className="aspect-[16/9] w-full object-cover" />
        <div className="p-4">
          <h2 className="text-[20px] font-bold text-[#333]">{libraryTitle(language, curated)}</h2>
          <p className="mt-1 text-[13px] text-[#777]">{librarySubtitle(language, curated)}</p>
          <button type="button" disabled={importing} onClick={() => void importSet()} className="duo-btn mt-4">
            {importing ? t(language, "importing") : t(language, "addToMyCards")}
          </button>
          {message ? <p className="mt-2 text-center text-[13px] text-[#555]">{message}</p> : null}
        </div>
      </div>

      <div className="overflow-hidden rounded-[16px] bg-white shadow-soft">
        {curated.words.map((word) => (
          <div key={word.target} className="border-b border-border/70 px-4 py-3 last:border-0">
            <p className="text-[15px] font-bold text-[#333]">{word.target}</p>
            <p className="text-[14px] text-[#555]">{word.translation}</p>
            {word.example ? <p className="mt-0.5 text-[13px] text-[#999]">{word.example}</p> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

export function LibraryCreatePage({ tab = "menu" }: { tab?: string }) {
  const { language } = useLanguage();
  const router = useRouter();
  const [active, setActive] = useState(tab === "video" || tab === "article" || tab === "set" ? tab : "menu");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deckName, setDeckName] = useState("");
  const [importStatus, setImportStatus] = useState("");

  useEffect(() => {
    if (tab === "video" || tab === "article" || tab === "set") setActive(tab);
  }, [tab]);

  async function saveVideo() {
    setError("");
    const youtubeId = parseYoutubeId(url);
    if (!youtubeId) {
      setError(t(language, "invalidYoutube"));
      return;
    }
    const item: CustomVideo = {
      id: `custom-video-${youtubeId}`,
      title: title.trim() || t(language, "myVideo"),
      youtubeId,
      author: "You",
      level: "easy",
    };
    saveCustomVideo(item);
    pushRecent({
      kind: "video",
      id: item.id,
      title: item.title,
      thumb: youtubeThumb(youtubeId),
    });
    router.push(`/library/videos/${item.id}`);
  }

  async function saveArticle() {
    setError("");
    let parsed: URL;
    try {
      parsed = new URL(url.trim());
    } catch {
      setError(t(language, "invalidArticleUrl"));
      return;
    }
    if (!/^https?:$/.test(parsed.protocol)) {
      setError(t(language, "httpOnly"));
      return;
    }
    const item: CustomArticle = {
      id: `custom-article-${Date.now()}`,
      title: title.trim() || parsed.hostname,
      url: parsed.toString(),
      author: "You",
      level: "moderate",
      readMinutes: 8,
    };
    saveCustomArticle(item);
    pushRecent({
      kind: "article",
      id: item.id,
      title: item.title,
      thumb: item.cover || "https://images.unsplash.com/photo-1456513080800-fbf7e7f0c47a?w=640&q=80",
    });
    router.push(`/library/articles/${item.id}`);
  }

  async function createDeck() {
    if (!deckName.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error(t(language, "signInRequired"));
      const { data, error: insertError } = await supabase
        .from("decks")
        .insert({ user_id: user.id, name: deckName.trim() })
        .select("id")
        .single();
      if (insertError || !data) throw new Error(insertError?.message || "Could not create set");
      router.push(`/library/sets/deck-${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function runBulkImport() {
    setBusy(true);
    setImportStatus("");
    try {
      const response = await fetch("/api/cards/bulk-import", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Import failed");
      setImportStatus(`${tFill(language, "cardsImported", { n: data.inserted || 0 })}${data.skipped ? tFill(language, "cardsSkipped", { n: data.skipped }) : ""}.`);
    } catch (err) {
      setImportStatus(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  if (active === "menu") {
    return (
      <div className="space-y-3 pb-6">
        <header className="flex items-center gap-3">
          <Link href="/library" className="text-[#555]"><ArrowLeft size={22} /></Link>
          <h1 className="text-[16px] font-bold text-[#333]">{t(language, "createOrImport")}</h1>
        </header>

        {[
          { id: "word", title: t(language, "addWordCard"), desc: t(language, "manuallyOrAi"), href: "/cards/new" },
          { id: "set", title: t(language, "newCardSet"), desc: t(language, "createEmptyDeck"), action: () => setActive("set") },
          { id: "video", title: t(language, "addYoutubeVideo"), desc: t(language, "freeYoutubeLink"), action: () => setActive("video") },
          { id: "article", title: t(language, "addArticleLink"), desc: t(language, "freeWebArticle"), action: () => setActive("article") },
          { id: "import", title: t(language, "importDuoList"), desc: t(language, "seedWordPack"), action: () => void runBulkImport() },
        ].map((item) => (
          item.href ? (
            <Link key={item.id} href={item.href} className="block rounded-[16px] bg-white px-4 py-4 shadow-soft transition active:scale-[.99]">
              <p className="text-[15px] font-bold text-[#333]">{item.title}</p>
              <p className="mt-0.5 text-[13px] text-[#777]">{item.desc}</p>
            </Link>
          ) : (
            <button
              key={item.id}
              type="button"
              disabled={busy}
              onClick={item.action}
              className="block w-full rounded-[16px] bg-white px-4 py-4 text-left shadow-soft transition active:scale-[.99] disabled:opacity-60"
            >
              <p className="text-[15px] font-bold text-[#333]">{item.title}</p>
              <p className="mt-0.5 text-[13px] text-[#777]">{item.desc}</p>
            </button>
          )
        ))}
        {importStatus ? <p className="px-1 text-center text-[13px] text-[#555]">{importStatus}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center gap-3">
        <button type="button" onClick={() => setActive("menu")} className="text-[#555]"><ArrowLeft size={22} /></button>
        <h1 className="text-[16px] font-bold text-[#333]">
          {active === "video" ? t(language, "addVideo") : active === "article" ? t(language, "addArticle") : t(language, "createSet")}
        </h1>
      </header>

      <div className="space-y-3 rounded-[16px] bg-white p-4 shadow-soft">
        {active === "set" ? (
          <>
            <label className="block text-[12px] font-semibold uppercase tracking-wide text-[#888]">{t(language, "setName")}</label>
            <input value={deckName} onChange={(e) => setDeckName(e.target.value)} className="duo-input-line border-border text-[18px]" placeholder={t(language, "egTravel")} />
            <button type="button" disabled={busy || !deckName.trim()} onClick={() => void createDeck()} className="duo-btn">
              {busy ? t(language, "creating") : t(language, "create")}
            </button>
          </>
        ) : (
          <>
            <label className="block text-[12px] font-semibold uppercase tracking-wide text-[#888]">{t(language, "title")}</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="duo-input-line border-border text-[18px]" placeholder={t(language, "optional")} />
            <label className="mt-3 block text-[12px] font-semibold uppercase tracking-wide text-[#888]">
              {active === "video" ? "YouTube URL" : t(language, "articleUrl")}
            </label>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="duo-input-line border-border text-[16px]"
              placeholder={active === "video" ? "https://youtube.com/watch?v=…" : "https://…"}
            />
            <button
              type="button"
              onClick={() => void (active === "video" ? saveVideo() : saveArticle())}
              className="duo-btn mt-2"
            >
              {t(language, "save")}
            </button>
          </>
        )}
        {error ? <p className="text-center text-[13px] text-red-600">{error}</p> : null}
      </div>
    </div>
  );
}

export function LibrarySectionList({ kind }: { kind: "videos" | "articles" | "courses" | "sets" }) {
  const { language } = useLanguage();
  const title =
    kind === "videos" ? t(language, "videos")
      : kind === "articles" ? t(language, "articles")
        : kind === "courses" ? t(language, "courses")
          : t(language, "setsOfCards");

  const items = useMemo(() => {
    if (kind === "videos") return LIBRARY_VIDEOS.map((v) => ({ id: v.id, href: `/library/videos/${v.id}`, title: libraryTitle(language, v), thumb: youtubeThumb(v.youtubeId), meta: v.duration }));
    if (kind === "articles") return LIBRARY_ARTICLES.map((a) => ({ id: a.id, href: `/library/articles/${a.id}`, title: libraryTitle(language, a), thumb: a.cover, meta: `${a.readMinutes} min` }));
    if (kind === "courses") return LIBRARY_COURSES.map((c) => ({ id: c.id, href: `/library/courses/${c.id}`, title: libraryTitle(language, c), thumb: c.cover, meta: librarySubtitle(language, c) }));
    return LIBRARY_SETS.map((s) => ({ id: s.id, href: `/library/sets/${s.id}`, title: libraryTitle(language, s), thumb: s.cover, meta: `${s.words.length} words` }));
  }, [kind, language]);

  return (
    <div className="space-y-3 pb-6">
      <header className="flex items-center gap-3">
        <Link href="/library" className="text-[#555]"><ArrowLeft size={22} /></Link>
        <h1 className="text-[16px] font-bold text-[#333]">{title}</h1>
      </header>
      {items.map((item) => (
        <Link key={item.id} href={item.href} className="flex gap-3 rounded-[14px] bg-white p-2.5 shadow-soft">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.thumb} alt="" className="h-16 w-24 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0 self-center">
            <p className="line-clamp-2 text-[14px] font-semibold text-[#333]">{item.title}</p>
            <p className="mt-1 text-[12px] text-[#888]">{item.meta}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}
