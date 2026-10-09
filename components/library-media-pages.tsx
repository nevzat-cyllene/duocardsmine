"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, Play, Star } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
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
  };
}

export function LibraryVideoPage({ id }: { id: string }) {
  const { language } = useLanguage();
  const tr = language === "tr";
  const [video, setVideo] = useState<LibraryVideo | null>(null);

  useEffect(() => {
    const item = resolveVideo(id);
    setVideo(item);
    if (item) {
      pushRecent({
        kind: "video",
        id: item.id,
        title: tr ? item.titleTr : item.title,
        thumb: youtubeThumb(item.youtubeId),
        meta: item.duration,
      });
    }
  }, [id, tr]);

  if (!video) {
    return (
      <div className="space-y-4 px-1 py-6">
        <Link href="/library" className="text-sm font-semibold text-accent">← Library</Link>
        <p className="text-muted">{tr ? "Video bulunamadı." : "Video not found."}</p>
      </div>
    );
  }

  const tone = levelColor(video.level);

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center gap-3">
        <Link href="/library" className="text-[#555]"><ArrowLeft size={22} /></Link>
        <h1 className="truncate text-[16px] font-bold text-[#333]">{tr ? "Video" : "Video"}</h1>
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
        <h2 className="text-[18px] font-bold leading-6 text-[#333]">{tr ? video.titleTr : video.title}</h2>
        <p className="mt-1 flex items-center gap-1 text-[13px] text-[#777]">
          <Star size={13} className="fill-[#FFC107] text-[#FFC107]" />
          {video.rating} · by {video.author}
        </p>
        {(tr ? video.descriptionTr : video.description) ? (
          <p className="mt-3 text-[14px] leading-6 text-[#555]">{tr ? video.descriptionTr : video.description}</p>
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
  const tr = language === "tr";
  const [article, setArticle] = useState<LibraryArticle | null>(null);

  useEffect(() => {
    const item = resolveArticle(id);
    setArticle(item);
    if (item) {
      pushRecent({
        kind: "article",
        id: item.id,
        title: tr ? item.titleTr : item.title,
        thumb: item.cover,
        meta: `${item.readMinutes} min`,
      });
    }
  }, [id, tr]);

  if (!article) {
    return (
      <div className="space-y-4 px-1 py-6">
        <Link href="/library" className="text-sm font-semibold text-accent">← Library</Link>
        <p className="text-muted">{tr ? "Makale bulunamadı." : "Article not found."}</p>
      </div>
    );
  }

  const tone = levelColor(article.level);

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center gap-3">
        <Link href="/library" className="text-[#555]"><ArrowLeft size={22} /></Link>
        <h1 className="truncate text-[16px] font-bold text-[#333]">{tr ? "Makale" : "Article"}</h1>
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
          <h2 className="text-[18px] font-bold leading-6 text-[#333]">{tr ? article.titleTr : article.title}</h2>
          <p className="mt-1 flex items-center gap-1 text-[13px] text-[#777]">
            <Star size={13} className="fill-[#FFC107] text-[#FFC107]" />
            {article.rating} · by {article.author}
          </p>
          {(tr ? article.descriptionTr : article.description) ? (
            <p className="mt-3 text-[14px] leading-6 text-[#555]">{tr ? article.descriptionTr : article.description}</p>
          ) : null}
          <a
            href={article.url}
            target="_blank"
            rel="noreferrer"
            className="duo-btn mt-5"
          >
            {tr ? "Makaleyi aç" : "Open article"}
          </a>
        </div>
      </div>
    </div>
  );
}

export function LibraryCoursePage({ id }: { id: string }) {
  const { language } = useLanguage();
  const tr = language === "tr";
  const course = getCourse(id);

  useEffect(() => {
    if (!course) return;
    pushRecent({
      kind: "course",
      id: course.id,
      title: tr ? course.titleTr : course.title,
      thumb: course.cover,
      meta: tr ? course.subtitleTr : course.subtitle,
    });
  }, [course, tr]);

  if (!course) {
    return <p className="p-4 text-muted">{tr ? "Kurs bulunamadı." : "Course not found."}</p>;
  }

  const videos = course.videoIds.map(getVideo).filter(Boolean) as LibraryVideo[];
  const articles = course.articleIds.map(getArticle).filter(Boolean) as LibraryArticle[];
  const set = course.setId ? getSet(course.setId) : null;

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center gap-3">
        <Link href="/library" className="text-[#555]"><ArrowLeft size={22} /></Link>
        <h1 className="truncate text-[16px] font-bold text-[#333]">{tr ? "Kurs" : "Course"}</h1>
      </header>

      <div className="overflow-hidden rounded-[16px] bg-white shadow-soft">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={course.cover} alt="" className="aspect-[16/9] w-full object-cover" />
        <div className="p-4">
          <h2 className="text-[20px] font-bold text-[#333]">{tr ? course.titleTr : course.title}</h2>
          <p className="mt-1 text-[13px] text-[#777]">{tr ? course.subtitleTr : course.subtitle}</p>
          <p className="mt-2 flex items-center gap-1 text-[13px] text-[#777]">
            <Star size={13} className="fill-[#FFC107] text-[#FFC107]" />
            {course.rating} · by {course.author}
          </p>
        </div>
      </div>

      {videos.length ? (
        <section className="space-y-2">
          <h3 className="px-1 text-[15px] font-bold text-[#333]">{tr ? "Videolar" : "Videos"}</h3>
          {videos.map((video) => (
            <Link key={video.id} href={`/library/videos/${video.id}`} className="flex gap-3 rounded-[14px] bg-white p-2.5 shadow-soft">
              <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-[#E8EEF5]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={youtubeThumb(video.youtubeId)} alt="" className="h-full w-full object-cover" />
                <span className="absolute inset-0 flex items-center justify-center"><Play size={16} className="text-white" fill="white" /></span>
              </div>
              <div className="min-w-0">
                <p className="line-clamp-2 text-[13px] font-semibold text-[#333]">{tr ? video.titleTr : video.title}</p>
                <p className="mt-1 text-[11px] text-[#888]">{video.duration} · {video.author}</p>
              </div>
            </Link>
          ))}
        </section>
      ) : null}

      {articles.length ? (
        <section className="space-y-2">
          <h3 className="px-1 text-[15px] font-bold text-[#333]">{tr ? "Makaleler" : "Articles"}</h3>
          {articles.map((article) => (
            <Link key={article.id} href={`/library/articles/${article.id}`} className="flex gap-3 rounded-[14px] bg-white p-2.5 shadow-soft">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={article.cover} alt="" className="h-16 w-24 shrink-0 rounded-lg object-cover" />
              <div className="min-w-0">
                <p className="line-clamp-2 text-[13px] font-semibold text-[#333]">{tr ? article.titleTr : article.title}</p>
                <p className="mt-1 text-[11px] text-[#888]">{article.readMinutes} min · {article.author}</p>
              </div>
            </Link>
          ))}
        </section>
      ) : null}

      {set ? (
        <Link href={`/library/sets/${set.id}`} className="block rounded-[14px] bg-white p-4 shadow-soft">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-[#00AEEF]">{tr ? "Kart seti" : "Card set"}</p>
          <p className="mt-1 text-[15px] font-bold text-[#333]">{tr ? set.titleTr : set.title}</p>
          <p className="mt-0.5 text-[12px] text-[#888]">{set.words.length} {tr ? "kelime" : "words"}</p>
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
  const { language } = useLanguage();
  const router = useRouter();
  const tr = language === "tr";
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
        title: isMyCards ? (tr ? "Kartlarım" : "My cards") : (tr ? "Kart setim" : "My set"),
        thumb: "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=640&q=80",
        meta: `${userCards.length} cards`,
      });
      return;
    }
    if (curated) {
      pushRecent({
        kind: "set",
        id: curated.id,
        title: tr ? curated.titleTr : curated.title,
        thumb: curated.cover,
        meta: `${curated.words.length} words`,
      });
    }
  }, [curated, id, isDeck, isMyCards, tr, userCards.length]);

  async function importSet() {
    if (!curated || importing) return;
    setImporting(true);
    setMessage("");
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error(tr ? "Oturum gerekli." : "Sign in required.");

      const { plan, toLearn } = await assertCanAddCard(
        supabase,
        user.id,
        user.email,
        tr ? "tr" : "en",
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
        setMessage(tr ? "Bu set zaten kartlarında." : "This set is already in your cards.");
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

      setMessage(tr ? `${created.length} kart eklendi.` : `${created.length} cards added.`);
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
            {isMyCards ? (tr ? "Kartlarım" : "My cards") : (tr ? "Kart setim" : "My set")}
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
        <p className="text-muted">{tr ? "Set bulunamadı." : "Set not found."}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center gap-3">
        <Link href="/library" className="text-[#555]"><ArrowLeft size={22} /></Link>
        <h1 className="truncate text-[16px] font-bold text-[#333]">{tr ? "Kart seti" : "Card set"}</h1>
      </header>

      <div className="overflow-hidden rounded-[16px] bg-white shadow-soft">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={curated.cover} alt="" className="aspect-[16/9] w-full object-cover" />
        <div className="p-4">
          <h2 className="text-[20px] font-bold text-[#333]">{tr ? curated.titleTr : curated.title}</h2>
          <p className="mt-1 text-[13px] text-[#777]">{tr ? curated.subtitleTr : curated.subtitle}</p>
          <button type="button" disabled={importing} onClick={() => void importSet()} className="duo-btn mt-4">
            {importing ? (tr ? "Ekleniyor…" : "Importing…") : tr ? "Kartlarıma ekle" : "Add to my cards"}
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
  const tr = language === "tr";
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
      setError(tr ? "Geçerli bir YouTube linki veya ID gir." : "Enter a valid YouTube link or ID.");
      return;
    }
    const item: CustomVideo = {
      id: `custom-video-${youtubeId}`,
      title: title.trim() || (tr ? "Benim videom" : "My video"),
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
      setError(tr ? "Geçerli bir makale linki gir." : "Enter a valid article URL.");
      return;
    }
    if (!/^https?:$/.test(parsed.protocol)) {
      setError(tr ? "Sadece http/https linkleri." : "Only http/https links.");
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
      if (!user) throw new Error(tr ? "Oturum gerekli." : "Sign in required.");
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
      setImportStatus(
        tr
          ? `${data.inserted || 0} kart eklendi${data.skipped ? ` (${data.skipped} atlandı)` : ""}.`
          : `${data.inserted || 0} cards added${data.skipped ? ` (${data.skipped} skipped)` : ""}.`,
      );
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
          <h1 className="text-[16px] font-bold text-[#333]">{tr ? "Oluştur veya içe aktar" : "Create or import"}</h1>
        </header>

        {[
          { id: "word", title: tr ? "Kelime / kart ekle" : "Add a word / card", desc: tr ? "Elle veya AI destekli" : "Manually or with AI", href: "/cards/new" },
          { id: "set", title: tr ? "Yeni kart seti" : "New card set", desc: tr ? "Boş bir deck oluştur" : "Create an empty deck", action: () => setActive("set") },
          { id: "video", title: tr ? "YouTube videosu ekle" : "Add YouTube video", desc: tr ? "Ücretsiz YouTube linki" : "Free YouTube link", action: () => setActive("video") },
          { id: "article", title: tr ? "Makale linki ekle" : "Add article link", desc: tr ? "Ücretsiz web makalesi" : "Free web article", action: () => setActive("article") },
          { id: "import", title: tr ? "DuoCards listesini içe aktar" : "Import DuoCards list", desc: tr ? "Hazır kelime paketi" : "Seed word pack", action: () => void runBulkImport() },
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
          {active === "video" ? (tr ? "Video ekle" : "Add video") : active === "article" ? (tr ? "Makale ekle" : "Add article") : (tr ? "Set oluştur" : "Create set")}
        </h1>
      </header>

      <div className="space-y-3 rounded-[16px] bg-white p-4 shadow-soft">
        {active === "set" ? (
          <>
            <label className="block text-[12px] font-semibold uppercase tracking-wide text-[#888]">{tr ? "Set adı" : "Set name"}</label>
            <input value={deckName} onChange={(e) => setDeckName(e.target.value)} className="duo-input-line border-border text-[18px]" placeholder={tr ? "Örn. Seyahat" : "e.g. Travel"} />
            <button type="button" disabled={busy || !deckName.trim()} onClick={() => void createDeck()} className="duo-btn">
              {busy ? (tr ? "Oluşturuluyor…" : "Creating…") : tr ? "Oluştur" : "Create"}
            </button>
          </>
        ) : (
          <>
            <label className="block text-[12px] font-semibold uppercase tracking-wide text-[#888]">{tr ? "Başlık" : "Title"}</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="duo-input-line border-border text-[18px]" placeholder={tr ? "İsteğe bağlı" : "Optional"} />
            <label className="mt-3 block text-[12px] font-semibold uppercase tracking-wide text-[#888]">
              {active === "video" ? "YouTube URL" : tr ? "Makale URL" : "Article URL"}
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
              {tr ? "Kaydet" : "Save"}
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
  const tr = language === "tr";
  const title =
    kind === "videos" ? (tr ? "Videolar" : "Videos")
      : kind === "articles" ? (tr ? "Makaleler" : "Articles")
        : kind === "courses" ? (tr ? "Kurslar" : "Courses")
          : (tr ? "Kart setleri" : "Sets of cards");

  const items = useMemo(() => {
    if (kind === "videos") return LIBRARY_VIDEOS.map((v) => ({ id: v.id, href: `/library/videos/${v.id}`, title: tr ? v.titleTr : v.title, thumb: youtubeThumb(v.youtubeId), meta: v.duration }));
    if (kind === "articles") return LIBRARY_ARTICLES.map((a) => ({ id: a.id, href: `/library/articles/${a.id}`, title: tr ? a.titleTr : a.title, thumb: a.cover, meta: `${a.readMinutes} min` }));
    if (kind === "courses") return LIBRARY_COURSES.map((c) => ({ id: c.id, href: `/library/courses/${c.id}`, title: tr ? c.titleTr : c.title, thumb: c.cover, meta: tr ? c.subtitleTr : c.subtitle }));
    return LIBRARY_SETS.map((s) => ({ id: s.id, href: `/library/sets/${s.id}`, title: tr ? s.titleTr : s.title, thumb: s.cover, meta: `${s.words.length} words` }));
  }, [kind, tr]);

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
