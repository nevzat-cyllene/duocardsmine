"use client";

import Link from "next/link";
import { calculateEnglishReview, englishReviewDirection } from "@/lib/learning/english-srs";
import { calculateNextReview } from "@/lib/learning/srs";
import { getReviewOutbox } from "@/lib/review-outbox";
import { continuesThisSitting, reconcileLearnCards, selectLearnRefill, shouldHoldForUpcomingCard } from "@/lib/learn-reconcile";
import { readCardContent, hasThreeExamples, writeCardContent } from "@/lib/card-content";
import { useRouter } from "next/navigation";
import {
  PointerEvent,
  SyntheticEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BookOpen,
  ChevronLeft,
  Keyboard,
  Languages,
  LoaderCircle,
  MessageCircleMore,
  Mic,
  Pencil,
  Plus,
  Settings,
} from "lucide-react";
import { CenteredSpeakText } from "@/components/centered-speak-text";
import {
  WordDetailModal,
  type EnrichedPayload,
} from "@/components/word-detail-modal";
import { CardInfoChat } from "@/components/card-info-chat";
import { LearnOptionsModal } from "@/components/learn-options-modal";
import { PronunciationResult } from "@/components/pronunciation-result";
import { StreakFlameBadge } from "@/components/streak-flame-badge";
import { TypingCheck, scoreSpelling } from "@/components/typing-check";
import { CardFaceIcon } from "@/components/card-face-icon";
import { VoiceRecordBar } from "@/components/voice-record-bar";
import { useLanguage } from "@/components/language-provider";
import { useSaveToast } from "@/components/save-toast";
import { createClient } from "@/lib/supabase/browser";
import { countToLearn, type PlanId } from "@/lib/plan-limits";
import { resolvePlan } from "@/lib/premium";
import { sanitizeCardTextFields } from "@/lib/example-safety";
import {
  prefetchSpeech,
  speakText,
  stopSpeech,
  unlockSpeech,
} from "@/lib/speech";
import { beginSwipe, endSwipe, moveSwipe, type SwipeGesture } from "@/lib/swipe-gesture";
import {
  type CardFilter,
  type LearnOptions,
  readLearnOptions,
} from "@/lib/learn-options";
import { appLangToSpeechLang } from "@/lib/speech-lang";
import {
  bestPronunciationMatch,
  consumePronunciationTry,
  isUnlimitedTries,
  readPronunciationTries,
} from "@/lib/pronunciation";
import { DAILY_FIRE_GOAL, type StreakStats } from "@/lib/streak";
import { enrichFromLearnCard, readClientDict, writeClientDict } from "@/lib/card-dictionary";
import { fetchCardEnrich } from "@/lib/card-enrich-client";
import { updateLearnCacheQueue } from "@/lib/learn-cache";
import {
  applyAgainOrderTail,
  forgetAgainCard,
  rememberAgainCard,
} from "@/lib/learn-again-order";
import { AGAIN_REQUEUE_OFFSET, requeueAgainCard } from "@/lib/learn-queue";
import type { LearnCard } from "@/lib/learn-types";
import { clearPracticeCache } from "@/lib/practice-cache";
import { publishProgressPatch } from "@/lib/progress-live";
import { metricBucket } from "@/lib/progress-display";
import { voiceRecordSupported } from "@/lib/voice-record";
import { t } from "@/lib/i18n";

type Card = LearnCard;

type UndoEntry = { card: Card; result: "correct" | "again"; reviewId: string; submittedAt: number };

function asSynonyms(value: string[] | null | undefined) {
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
}

function matchesFilter(card: Card, filter: CardFilter) {
  if (filter === "all") return true;
  const state = (card.progress?.state || "NEW").toUpperCase();
  if (filter === "new") return state === "NEW";
  if (filter === "learning") return state === "LEARNING";
  if (filter === "learned") return state === "LEARNED" || state === "KNOWN";
  return true;
}

function usePhonetic(word: string, stored: string | null, enabled: boolean) {
  const [ipa, setIpa] = useState("");
  useEffect(() => {
    if (!enabled) {
      setIpa("");
      return;
    }
    // Prefer live dictionary IPA; never keep AI-invented phonetics
    setIpa("");
    const clean = word.trim();
    if (clean.length < 2) return;
    let cancelled = false;
    void (async () => {
      const { fetchPhonetic } = await import("@/lib/phonetic");
      const text = await fetchPhonetic(clean);
      if (!cancelled) setIpa(text || "");
    })();
    return () => {
      cancelled = true;
    };
  }, [word, stored, enabled]);
  return ipa;
}

/** Contained deck layers behind the active card — no content, no spill. */
function DeckPeek({ depth }: { depth: 1 | 2 }) {
  // depth 1 = nearer, depth 2 = further back
  const y = depth === 1 ? 7 : 14;
  const scale = depth === 1 ? 0.982 : 0.964;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-[10px] rounded-[24px] border border-[#E2E7ED] bg-white"
      style={{
        zIndex: depth === 1 ? 2 : 1,
        transform: `translate3d(0, ${y}px, 0) scale(${scale})`,
        transformOrigin: "50% 0%",
        boxShadow:
          depth === 1
            ? "0 4px 14px rgba(38,50,56,0.07)"
            : "0 3px 10px rgba(38,50,56,0.05)",
      }}
    />
  );
}

/** Target phrase — same standard speak shell as examples. */
function CenteredWord({
  text,
  speakText: speakValue,
  rate,
  lang,
  size = 22,
}: {
  text: string;
  speakText?: string;
  rate: number;
  lang: string;
  size?: number;
}) {
  return (
    <CenteredSpeakText
      text={text}
      speak={speakValue || text}
      rate={rate}
      lang={lang}
      fontSize={size}
      preferSingleLine
      textClassName="font-medium leading-snug text-[#333]"
    />
  );
}

export function LearningSession({
  initialCards,
  userId,
  initialStreak,
  onInteract,
  pinnedCardId = null,
  shellActive = true,
  initialNewRemaining = null,
}: {
  initialCards: Card[];
  userId?: string;
  initialStreak: StreakStats;
  onInteract?: () => void;
  /** Opened from My Cards — stay on this card even if it is learned or not due. */
  pinnedCardId?: string | null;
  /** True when this session opened with zero due/new cards (not “finished the pile”). */
  queueStartedEmpty?: boolean;
  /** False when AppShell hides the learn keep-alive panel — close INFO so it cannot steal taps. */
  shellActive?: boolean;
  /** English new-card budget left today. Null for other languages. */
  initialNewRemaining?: number | null;
}) {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const { flash } = useSaveToast();
  const router = useRouter();
  const reviewsDirtyRef = useRef(false);
  const leavingRef = useRef(false);
  const gestureRef = useRef<SwipeGesture | null>(null);

  function goHome() {
    if (leavingRef.current) return;
    leavingRef.current = true;
    stopSpeech();
    updateLearnCacheQueue(allCardsRef.current);
    // Home is already mounted. The shell leaves the deck without walking older cards.
    window.dispatchEvent(new Event("wordnest-show-home"));
  }

  function leaveDeck(event: { preventDefault(): void; stopPropagation(): void }) {
    event.preventDefault();
    event.stopPropagation();
    goHome();
  }
  const [options, setOptions] = useState<LearnOptions>(defaultSafeOptions);
  const [allCards, setAllCards] = useState(initialCards);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exiting, setExiting] = useState<"left" | "right" | null>(null);
  const [message, setMessage] = useState("");
  const [showExampleTranslation, setShowExampleTranslation] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoKey, setInfoKey] = useState(0);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [refilling, setRefilling] = useState(false);
  const [deckExhausted, setDeckExhausted] = useState(initialCards.length === 0);
  const [holdingDeck, setHoldingDeck] = useState(false);
  const [heldCard, setHeldCard] = useState<Card | null>(null);
  const [queueError, setQueueError] = useState(false);
  const [nextDueAt, setNextDueAt] = useState<string | null>(null);
  const [newRemaining, setNewRemaining] = useState<number | null>(initialNewRemaining);
  const [retryQueue, setRetryQueue] = useState(0);
  const [savingReview, setSavingReview] = useState(false);
  const reviewLock = useRef(false);
  const suppressFlipUntil = useRef(0);
  const [reviewUserId, setReviewUserId] = useState(userId || "");
  const outbox = useMemo(() => reviewUserId ? getReviewOutbox(reviewUserId) : null, [reviewUserId]);
  const [syncPending, setSyncPending] = useState(0);
  const englishStudy = (targetLanguage || "en") === "en";
  const seenIdsRef = useRef(new Set(initialCards.map((item) => item.id)));
  const allCardsRef = useRef(initialCards);
  allCardsRef.current = allCards;
  const upcomingRef = useRef<Array<{ card: Card; dueAt: number }>>([]);
  const upcomingTimerRef = useRef<number | null>(null);
  const holdRetryRef = useRef<number | null>(null);
  const promoteUpcomingRef = useRef<() => void>(() => {});
  const deckExhaustedRef = useRef(false);
  deckExhaustedRef.current = deckExhausted;
  const holdingAnswerRef = useRef(false);

  useEffect(() => {
    if (!shellActive && infoOpen) setInfoOpen(false);
  }, [shellActive, infoOpen]);

  // The deck stays mounted under the home tab. Arm the back button again
  // the next time this screen is showing.
  useEffect(() => {
    if (shellActive) leavingRef.current = false;
  }, [shellActive]);

  // Warm add-word route while studying so the + button paints instantly.
  useEffect(() => {
    if (!shellActive) return;
    router.prefetch("/cards/new");
  }, [shellActive, router]);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [todayFires, setTodayFires] = useState(initialStreak.todayFires);
  const [streakDays, setStreakDays] = useState(initialStreak.streakDays);
  const [dictByTarget, setDictByTarget] = useState<
    Record<string, EnrichedPayload>
  >({});
  const [exampleTranslation, setExampleTranslation] = useState("");
  const [translatingExample, setTranslatingExample] = useState(false);
  const [recording, setRecording] = useState(false);
  const [pronResult, setPronResult] = useState<{
    score: number;
    heard: string;
    remaining: number;
  } | null>(null);
  const [pronTries, setPronTries] = useState(10);
  const [plan, setPlan] = useState<PlanId>("FREE");
  const [toLearnCount, setToLearnCount] = useState(0);
  const [typingOpen, setTypingOpen] = useState(false);
  const [typingDraft, setTypingDraft] = useState("");
  const [typingResult, setTypingResult] = useState<{
    score: number;
    typed: string;
  } | null>(null);
  const fetchedDict = useRef(new Set<string>());
  const enrichInflight = useRef(new Set<string>());
  const spokenFor = useRef<string | null>(null);
  const hydratedQueue = useRef(false);
  useEffect(() => {
    setOptions(readLearnOptions());
    function sync(event: Event) {
      const detail = (event as CustomEvent<LearnOptions>).detail;
      if (detail) setOptions(detail);
      else setOptions(readLearnOptions());
    }
    window.addEventListener("wordnest-learn-options", sync);

    void (async () => {
      try {
        const supabase = await createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          setPronTries(readPronunciationTries("FREE"));
          return;
        }
        setReviewUserId(user.id);
        const [{ data: profile }, { data: progress }] = await Promise.all([
          supabase.from("profiles").select("plan").eq("id", user.id).maybeSingle(),
          supabase
            .from("card_progress")
            .select("state,review_box,due_at")
            .eq("user_id", user.id),
        ]);
        const nextPlan = resolvePlan(user.email, profile?.plan);
        setPlan(nextPlan);
        setPronTries(readPronunciationTries(nextPlan));
        setToLearnCount(countToLearn(progress || []));
      } catch {
        setPronTries(readPronunciationTries("FREE"));
      }
    })();

    return () => {
      window.removeEventListener("wordnest-learn-options", sync);
    };
  }, []);

  const queueHeadRef = useRef<string | null>(null);
  useEffect(() => {
    const next = reconcileLearnCards(initialCards, targetLanguage || "en", reviewUserId, Date.now(), pinnedCardId);
    const head = next[0]?.id || null;
    const sameCard = queueHeadRef.current != null && queueHeadRef.current === head;
    queueHeadRef.current = head;
    setAllCards(next);
    if (!sameCard) {
      setIndex(0);
      setFlipped(false);
    }
    // A queue we already know is empty is the empty state, not a white wait.
    setDeckExhausted(next.length === 0 && upcomingRef.current.length === 0);
    setHeldCard(null);
    seenIdsRef.current = new Set(next.map((item) => item.id));
  }, [initialCards, targetLanguage, reviewUserId, pinnedCardId]);

  // Prepare the next cards while there is still enough time to hide a slow
  // network request. Swiping the remaining cards must not cancel that request —
  // cancelling it is what left the deck on a loading / syncing / empty screen.
  const refillInFlight = useRef(false);
  const lowDeck = allCards.length <= 5;
  useEffect(() => {
    if (!shellActive || savingReview || queueError) return;
    const count = allCardsRef.current.length;
    // A card opened from My Cards should paint before the full deck request.
    if (pinnedCardId && count <= 1 && allCardsRef.current[0]?.id === pinnedCardId) return;
    if (count > 5) return;
    if (refillInFlight.current) return;

    let cancelled = false;
    let active = true;
    refillInFlight.current = true;
    const background = deckExhaustedRef.current && count === 0;
    if (count === 0 && !background) setRefilling(true);
    void (async () => {
      try {
        const study = (targetLanguage || "en").toLowerCase();
        const response = await fetch(
          `/api/learn/queue?lang=${encodeURIComponent(study)}`,
          { cache: "no-store", signal: AbortSignal.timeout(12000) },
        );
        if (!response.ok) throw new Error("queue");
        const fresh = (await response.json()) as {
          queue?: Card[];
          streakStats?: StreakStats;
          nextDueAt?: string | null;
          newRemaining?: number;
        };
        if (cancelled) return;
        setNextDueAt(fresh.nextDueAt || null);
        if (typeof fresh.newRemaining === "number") setNewRemaining(fresh.newRemaining);
        setQueueError(false);
        const more = applyAgainOrderTail(selectLearnRefill(
          allCardsRef.current, fresh.queue || [], seenIdsRef.current, study, reviewUserId,
        ));
        const arrived = new Set(more.map((item) => item.id));
        if (arrived.size) {
          upcomingRef.current = upcomingRef.current.filter((item) => !arrived.has(item.card.id));
        }
        if (!more.length) {
          const hold = shouldHoldForUpcomingCard({
            parkedCount: upcomingRef.current.length,
            visibleCount: allCardsRef.current.length,
            nextDueAt: fresh.nextDueAt,
          });
          if (hold) {
            if (!allCardsRef.current.length && upcomingRef.current.length > 0) setHoldingDeck(true);
            if (fresh.nextDueAt && continuesThisSitting(fresh.nextDueAt)) {
              if (holdRetryRef.current != null) window.clearTimeout(holdRetryRef.current);
              const due = Date.parse(fresh.nextDueAt);
              holdRetryRef.current = window.setTimeout(() => {
                holdRetryRef.current = null;
                setRetryQueue((n) => n + 1);
              }, Math.max(350, due - Date.now()));
            }
            return;
          }
          if (holdRetryRef.current != null) {
            window.clearTimeout(holdRetryRef.current);
            holdRetryRef.current = null;
          }
          setHoldingDeck(false);
          setDeckExhausted(true);
          return;
        }
        if (holdRetryRef.current != null) {
          window.clearTimeout(holdRetryRef.current);
          holdRetryRef.current = null;
        }
        for (const item of more) seenIdsRef.current.add(item.id);
        setAllCards((items) => {
          const ids = new Set(items.map((item) => item.id));
          const extra = more.filter((item) => !ids.has(item.id));
          return extra.length ? [...items, ...extra] : items;
        });
        setDeckExhausted(false);
        setHoldingDeck(false);
        if (fresh.streakStats) {
          setTodayFires(fresh.streakStats.todayFires);
          setStreakDays(fresh.streakStats.streakDays);
        }
      } catch {
        if (!cancelled) setQueueError(true);
      } finally {
        if (active) refillInFlight.current = false;
        if (!cancelled) setRefilling(false);
      }
    })();
    return () => {
      cancelled = true;
      active = false;
      refillInFlight.current = false;
    };
  }, [lowDeck, retryQueue, shellActive, savingReview, queueError, targetLanguage, reviewUserId, pinnedCardId]);

  // A finished sitting refreshes quietly. Clearing the deck here used to flash
  // the loading screen on every poll and every synced answer.
  useEffect(() => {
    if (!shellActive || allCards.length || !deckExhausted) return;
    const dueIn = nextDueAt ? Date.parse(nextDueAt) - Date.now() : 60_000;
    const delay = Number.isFinite(dueIn) ? Math.max(1_000, Math.min(Math.max(dueIn, 0), 60_000)) : 60_000;
    const timer = window.setTimeout(() => setRetryQueue((n) => n + 1), delay);
    return () => window.clearTimeout(timer);
  }, [shellActive, allCards.length, deckExhausted, nextDueAt, retryQueue]);

  useEffect(() => () => {
    if (upcomingTimerRef.current != null) window.clearTimeout(upcomingTimerRef.current);
    if (holdRetryRef.current != null) window.clearTimeout(holdRetryRef.current);
  }, []);

  // Edit → Save returns via router.back() while this session stays mounted — apply patches live.
  useEffect(() => {
    function onCardUpdated(ev: Event) {
      const detail = (ev as CustomEvent<{
        id: string;
        notes?: string | null;
        target?: string;
        translation?: string | null;
        definition?: string | null;
        example?: string | null;
        example_translation?: string | null;
        phonetic?: string | null;
        image_url?: string | null;
        synonyms?: string[] | null;
        usage_note?: string | null;
      }>).detail;
      if (!detail?.id) return;
      setAllCards((items) => {
        const prev = items.find((item) => item.id === detail.id);
        if (prev && detail.target && detail.target !== prev.target) {
          fetchedDict.current.delete(prev.target);
          queueMicrotask(() => {
            setDictByTarget((current) => {
              if (!(prev.target in current)) return current;
              const copy = { ...current };
              delete copy[prev.target];
              return copy;
            });
          });
        }
        return items.map((item) => {
          if (item.id !== detail.id) return item;
          return {
            ...item,
            ...(detail.notes !== undefined ? { notes: detail.notes } : null),
            ...(detail.target !== undefined ? { target: detail.target } : null),
            ...(detail.translation !== undefined ? { translation: detail.translation } : null),
            ...(detail.definition !== undefined ? { definition: detail.definition } : null),
            ...(detail.example !== undefined ? { example: detail.example } : null),
            ...(detail.example_translation !== undefined
              ? { example_translation: detail.example_translation }
              : null),
            ...(detail.phonetic !== undefined ? { phonetic: detail.phonetic } : null),
            ...(detail.image_url !== undefined ? { image_url: detail.image_url } : null),
            ...(detail.synonyms !== undefined ? { synonyms: detail.synonyms } : null),
            ...(detail.usage_note !== undefined ? { usage_note: detail.usage_note } : null),
          };
        });
      });
      setExampleTranslation("");
      setShowExampleTranslation(false);
      setFlipped(false);
    }
    window.addEventListener("wordnest:card-updated", onCardUpdated);
    return () => window.removeEventListener("wordnest:card-updated", onCardUpdated);
  }, []);

  // Keep the client cache in sync so coming back to /learn shows the true remaining queue.
  useEffect(() => {
    if (!hydratedQueue.current) {
      hydratedQueue.current = true;
      return;
    }
    updateLearnCacheQueue(allCards);
  }, [allCards]);

  useEffect(() => {
    setTodayFires(initialStreak.todayFires);
    setStreakDays(initialStreak.streakDays);
  }, [initialStreak]);

  // Remember the open deck when the app is backgrounded. Do not wipe it —
  // a reload would otherwise sit on the white card and lose this place.
  useEffect(() => {
    function rememberPlace() {
      updateLearnCacheQueue(allCardsRef.current);
      gestureRef.current = null;
      reviewLock.current = false;
      setDragging(false);
      setRefilling(false);
      if (!reviewsDirtyRef.current) return;
      reviewsDirtyRef.current = false;
      clearPracticeCache();
    }
    function onVisibility() {
      if (document.visibilityState === "hidden") rememberPlace();
      else {
        gestureRef.current = null;
        reviewLock.current = false;
        setDragging(false);
        setRefilling(false);
      }
    }
    window.addEventListener("pagehide", rememberPlace);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", rememberPlace);
      document.removeEventListener("visibilitychange", onVisibility);
      stopSpeech();
    };
  }, [router]);

  function bumpFire() {
    setTodayFires((current) => {
      const next = current + 1;
      // First time today hitting the goal → streak becomes at least 1 / +1 if continuing
      if (current < DAILY_FIRE_GOAL && next >= DAILY_FIRE_GOAL) {
        setStreakDays((days) =>
          Math.max(1, days + (initialStreak.todayGoalMet ? 0 : 1))
        );
      }
      return next;
    });
  }

  function dropFire() {
    setTodayFires((current) => Math.max(0, current - 1));
  }

  useEffect(() => {
    if (!outbox) return;
    const update = () => {
      setSyncPending(outbox.snapshot().length);
    };
    const unsubscribe = outbox.subscribe((entry, receipt) => {
      update();
      if (!entry || !receipt) return;
      reviewsDirtyRef.current = true;
      // A synced answer must not reopen the deck. Doing that replaced the next
      // card with "Syncing your answers…" until the following refetch.
      if (receipt.nextDueAt) setNextDueAt((previous) => !previous || Date.parse(receipt.nextDueAt!) < Date.parse(previous) ? receipt.nextDueAt : previous);
      if (receipt.applied !== false) {
        setUndoStack((stack) => [...stack.filter((row) => row.reviewId !== entry.reviewId), { card: entry.card, result: entry.result, reviewId: entry.reviewId, submittedAt: entry.submittedAt }]
          .sort((a, b) => a.submittedAt - b.submittedAt).slice(-5));
        bumpFire();
        if (entry.result === "correct" && metricBucket(entry.card.progress || {}) === "toLearn") setToLearnCount((n) => Math.max(0, n - 1));
      }
      clearPracticeCache();
    });
    update();
    void outbox.flush();
    const retry = () => {
      if (navigator.onLine && outbox.snapshot().some((entry) => entry.status !== "pending")) outbox.retry(true);
    };
    const timer = window.setInterval(retry, 5000);
    window.addEventListener("online", retry);
    return () => { unsubscribe(); window.clearInterval(timer); window.removeEventListener("online", retry); };
    // bumpFire uses the daily-goal value; all other updates use functional setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outbox, initialStreak.todayGoalMet]);

  const cards = useMemo(
    () =>
      allCards
        .filter((card) => matchesFilter(card, options.filter))
        .map((card) => ({ ...card, ...sanitizeCardTextFields(card, englishStudy) })),
    [allCards, options.filter, englishStudy]
  );

  const liveCard = cards[index];
  // Last card of a thin stack stays put until the next one is actually ready.
  // Replacing it with a loading / syncing page was the flash at the end of a batch.
  const holdingAnswer =
    !liveCard &&
    heldCard != null &&
    !queueError &&
    (holdingDeck || upcomingRef.current.length > 0 || refilling || !deckExhausted);
  holdingAnswerRef.current = holdingAnswer;
  const card = liveCard ?? (holdingAnswer ? heldCard ?? undefined : undefined);
  useEffect(() => {
    if (liveCard && heldCard) setHeldCard(null);
  }, [liveCard, heldCard]);

  const direction = englishStudy ? englishReviewDirection(card?.progress?.review_box || 0, Boolean(card?.translation)) : "target_to_native";
  const reverse = direction === "native_to_target";
  // Words stay slightly brisk (-8% Edge). Examples use natural rate to avoid long-line warble.
  const rate = options.slowAudio ? 0.65 : 0.92;
  const exampleRate = options.slowAudio ? 0.65 : 1;
  const speakLang = appLangToSpeechLang(targetLanguage, options.accent);
  const phonetic = usePhonetic(
    card?.target || "",
    card?.phonetic || null,
    options.showPronunciation
  );
  const enriched = card ? dictByTarget[card.target] : undefined;

  // Warm current first (shares in-flight with autoplay), then example + next card.
  // KU: start example/next in parallel — kurdishtts is slow; EN stays sequential.
  useEffect(() => {
    if (!cards.length) return;
    const current = cards[index];
    if (!current) return;
    const wordOpts = { lang: speakLang, rate };
    const exampleOpts = { lang: speakLang, rate: exampleRate };
    const isKu = String(speakLang || "").toLowerCase().startsWith("ku");
    let cancelled = false;
    void (async () => {
      const words = [current.target, cards[index + 1]?.target, cards[index + 2]?.target].filter(Boolean) as string[];
      const wordWarm = Promise.all(words.map((value) => prefetchSpeech(value, wordOpts)));
      if (isKu && current.example) void prefetchSpeech(current.example, exampleOpts);
      await wordWarm;
      if (cancelled) return;
      if (!isKu && current.example) void prefetchSpeech(current.example, exampleOpts);
    })();
    return () => {
      cancelled = true;
    };
  }, [cards, index, speakLang, rate, exampleRate]);

  useEffect(() => {
    setShowExampleTranslation(false);
    setExampleTranslation(card?.example_translation || "");
    setTranslatingExample(false);
    setTypingOpen(false);
    setTypingDraft("");
    setTypingResult(null);
  }, [card?.id, card?.example_translation]);

  function playCardWord(force = false) {
    if (!card) return;
    if (!force && (spokenFor.current === card.id || (reverse && !flipped))) return;
    spokenFor.current = card.id;
    // Play immediately (shares in-flight fetch with prefetch) — don't wait on prefetch first.
    speakText(card.target, { rate, lang: speakLang, auto: !force, force });
  }

  function closeTypingCheck() {
    setTypingOpen(false);
    setTypingDraft("");
    setTypingResult(null);
  }

  function openTypingCheck() {
    if (!card) return;
    setRecording(false);
    setPronResult(null);
    unlockSpeech();
    setTypingDraft("");
    setTypingResult(null);
    setTypingOpen(true);
    setFlipped(false);
    speakText(card.target, { rate, lang: speakLang, force: true });
  }

  function submitTypingCheck() {
    if (!card) return;
    const typed = typingDraft.trim();
    if (!typed) return;
    setTypingResult({
      score: scoreSpelling(card.target, typed),
      typed,
    });
  }

  // Prefetch dictionary for the visible card only — never block opening on a queue of Groq calls.
  useEffect(() => {
    const visible = allCards[index];
    const target = visible?.target?.trim() || "";
    if (!target || fetchedDict.current.has(target) || enrichInflight.current.has(target)) {
      return;
    }
    // Cards that already have a definition/example don't need a cold enrich to open the deck.
    if ((visible?.definition || "").trim().length >= 8 || (visible?.example || "").trim().length >= 8) {
      return;
    }

    let cancelled = false;
    enrichInflight.current.add(target);

    void (async () => {
      try {
        const result = await fetchCardEnrich(
          {
            target,
            nativeLanguage: nativeLanguage || "tr",
            targetLanguage: targetLanguage || "en",
          },
          { attempts: 2 },
        );
        if (cancelled) return;
        // Mark attempted either way so a failing language pair can't stall /learn.
        fetchedDict.current.add(target);
        if (result.ok) {
          setDictByTarget((current) => ({ ...current, [target]: result.data }));
          writeClientDict(target, nativeLanguage || "tr", targetLanguage || "en", result.data);
          if ((targetLanguage || "en") === "en" && visible) {
            const notes = writeCardContent(visible.notes, { target, nativeLanguage: nativeLanguage || "tr", definitionTurkish: result.data.definitionTurkish, examples: result.data.examples });
            void fetch(`/api/cards/${visible.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notes }) });
          }
        }
      } catch {
        fetchedDict.current.add(target);
      } finally {
        enrichInflight.current.delete(target);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [allCards, index, nativeLanguage, targetLanguage]);

  async function toggleExampleTranslation() {
    if (!card || translatingExample) return;
    if (showExampleTranslation) {
      setShowExampleTranslation(false);
      return;
    }
    setShowExampleTranslation(true);
    if (exampleTranslation || !card.example) return;
    if (card.example_translation) { setExampleTranslation(card.example_translation); return; }
    setTranslatingExample(true);
    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: card.example, from: "en", to: "tr" }),
      });
      const data = (await response.json()) as {
        translation?: string;
        code?: string;
        error?: string;
      };
      if (data.translation) {
        setExampleTranslation(data.translation);
      } else if (data.code === "QUOTA" || response.status === 429) {
        setExampleTranslation(data.error || t(language, "translateQuota"));
      }
    } catch {
      /* leave the line empty */
    } finally {
      setTranslatingExample(false);
    }
  }

  const detailWord = useMemo(() => {
    if (!card) return null;
    const lines = (card.usage_note || "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    return {
      target: card.target,
      definition: card.definition,
      definitionTurkish: readCardContent(card.notes, card.target)?.definitionTurkish || "",
      studyLanguage: targetLanguage || "en",
      translation: card.translation,
      usageNote: lines[0] || null,
      usageNoteTurkish: lines[1] || lines[0] || null,
      synonyms: asSynonyms(card.synonyms),
      examples: readCardContent(card.notes, card.target)?.examples || (card.example
        ? [{ english: card.example, turkish: card.example_translation || "" }] : []),
    };
  }, [card, targetLanguage]);

  // Seed dictionary from the card itself so Book opens instantly.
  useEffect(() => {
    if (!card?.target) return;
    const saved = enrichFromLearnCard(card);
    const cached = readClientDict(card.target, nativeLanguage || "tr", targetLanguage || "en");
    const seeded = hasThreeExamples(saved) ? saved : hasThreeExamples(cached) ? cached! : saved;
    setDictByTarget((current) => {
      if (current[card.target]) return current;
      return { ...current, [card.target]: seeded };
    });
    writeClientDict(card.target, nativeLanguage || "tr", targetLanguage || "en", seeded);
  }, [card, nativeLanguage, targetLanguage]);

  function openPronunciationCheck() {
    if (!card) return;
    if (recording) {
      setRecording(false);
      return;
    }

    const remaining = readPronunciationTries(plan);
    setPronTries(remaining);
    if (!isUnlimitedTries(remaining) && remaining <= 0) {
      flash(t(language, "pronNoTries"));
      return;
    }

    if (!voiceRecordSupported()) {
      flash(t(language, "pronMicUnsupported"));
      return;
    }

    unlockSpeech();
    setPronResult(null);
    setTypingOpen(false);
    setTypingDraft("");
    setTypingResult(null);
    flash(t(language, "pronListen"));
    setRecording(true);
  }

  function handlePronunciationTranscript(text: string) {
    if (!card) return;
    setRecording(false);
    const expected = card.target.trim();
    const best = bestPronunciationMatch(expected, [{ transcript: text }]);
    const left = consumePronunciationTry(plan);
    setPronTries(left);
    setPronResult({
      score: best.score,
      heard: best.heard,
      remaining: left,
    });
  }

  const handleFilterChange = useCallback((filter: CardFilter) => {
    setOptions((current) => ({ ...current, filter }));
    setIndex(0);
    setFlipped(false);
  }, []);

  function clearUpcomingTimer() {
    if (upcomingTimerRef.current != null) {
      window.clearTimeout(upcomingTimerRef.current);
      upcomingTimerRef.current = null;
    }
  }

  function armUpcomingTimer() {
    clearUpcomingTimer();
    const nextAt = upcomingRef.current.reduce((min, item) => Math.min(min, item.dueAt), Infinity);
    if (!Number.isFinite(nextAt)) return;
    upcomingTimerRef.current = window.setTimeout(
      () => promoteUpcomingRef.current(),
      Math.max(250, nextAt - Date.now()),
    );
  }

  promoteUpcomingRef.current = () => {
    const now = Date.now();
    const due: Card[] = [];
    const later: Array<{ card: Card; dueAt: number }> = [];
    for (const item of upcomingRef.current) {
      if (item.dueAt <= now + 400) due.push(item.card);
      else later.push(item);
    }
    upcomingRef.current = later;
    if (due.length) {
      setAllCards((items) => {
        const ids = new Set(items.map((item) => item.id));
        const add = due.filter((item) => !ids.has(item.id));
        return add.length ? [...items, ...add] : items;
      });
      setDeckExhausted(false);
      setQueueError(false);
      setHoldingDeck(false);
    }
    if (upcomingRef.current.length) armUpcomingTimer();
    else if (!due.length) setHoldingDeck(false);
  };

  async function undo() {
    const last = undoStack[undoStack.length - 1];
    if (!last || reviewLock.current || syncPending > 0) return;
    reviewLock.current = true; setSavingReview(true);
    try {
      const response = await fetch("/api/reviews", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "undo", cardId: last.card.id, reviewId: last.reviewId, userId: reviewUserId }), signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error();
      const restored = await response.json();
      onInteract?.();
      setUndoStack((stack) => stack.slice(0, -1));
      upcomingRef.current = upcomingRef.current.filter((item) => item.card.id !== last.card.id);
      armUpcomingTimer();
      setAllCards((items) => [{ ...last.card, progress: { state: restored.state, review_box: restored.reviewBox, due_at: restored.nextDueAt } }, ...items.filter((item) => item.id !== last.card.id)]);
      setIndex(0); setFlipped(false); setDragX(0); setDeckExhausted(false); setHoldingDeck(false); setHeldCard(null); setQueueError(false);
      forgetAgainCard(last.card.id); dropFire();
      publishProgressPatch({ cardId: last.card.id, state: restored.state, review_box: restored.reviewBox, due_at: restored.nextDueAt });
      clearPracticeCache();
    } catch { setMessage(t(language, "progressSaveFail")); }
    finally { reviewLock.current = false; setSavingReview(false); }
  }

  async function review(result: "correct" | "again") {
    if (!card || exiting || reviewLock.current || holdingAnswerRef.current) return;
    if (!outbox) { setDragX(0); setMessage(language === "tr" ? "Oturum hazırlanıyor, bir kez daha dene." : "Session is loading. Please try again."); return; }
    reviewLock.current = true;
    onInteract?.(); setMessage("");
    const reviewed = card;
    const remainingCount = allCards.filter((item) => item.id !== reviewed.id).length;
    try {
      const operation = outbox.enqueue({ card: reviewed, userId: reviewUserId, result, direction, reviewId: crypto.randomUUID(), submittedAt: Date.now(), status: "pending" });
      const next = englishStudy ? calculateEnglishReview(reviewed.progress?.review_box || 0, operation.result) : calculateNextReview(reviewed.progress?.review_box || 0, operation.result);
      const predicted = { state: next.state, review_box: next.nextBox, due_at: next.dueAt.toISOString() };
      // Persist locally first, then animate immediately. HTTP completion never owns the deck lock.
      publishProgressPatch({ cardId: reviewed.id, ...predicted });
      const keepsVisibleCard = operation.result === "again" || remainingCount > 0;
      const sittingContinues =
        !keepsVisibleCard &&
        ((operation.result !== "again" && continuesThisSitting(predicted.due_at)) ||
          upcomingRef.current.length > 0 ||
          refillInFlight.current ||
          !deckExhaustedRef.current);
      // A thin stack has nothing behind the card. Flinging it away shows the
      // loading screen. Keep the word in place until the next card is ready.
      if (!sittingContinues) {
        setExiting(operation.result === "correct" ? "right" : "left");
        setDragX(operation.result === "correct" ? window.innerWidth + 80 : -(window.innerWidth + 80));
        await new Promise((resolve) => window.setTimeout(resolve, 160));
      }
      reviewsDirtyRef.current = true;
      if (operation.result === "again") rememberAgainCard(reviewed.id);
      else forgetAgainCard(reviewed.id);
      if (operation.result === "again") {
        upcomingRef.current = upcomingRef.current.filter((item) => item.card.id !== reviewed.id);
      } else if (continuesThisSitting(predicted.due_at)) {
        const dueAt = Date.parse(predicted.due_at);
        upcomingRef.current = [
          ...upcomingRef.current.filter((item) => item.card.id !== reviewed.id),
          { card: { ...reviewed, progress: predicted }, dueAt },
        ];
        armUpcomingTimer();
      }
      if (sittingContinues) setHeldCard(reviewed);
      if (!keepsVisibleCard && upcomingRef.current.length > 0) setHoldingDeck(true);
      setAllCards((items) => {
        const remaining = items.filter((item) => item.id !== reviewed.id);
        if (operation.result !== "again") return remaining;
        return requeueAgainCard(remaining, { ...reviewed, progress: predicted }, AGAIN_REQUEUE_OFFSET);
      });
      setIndex(0); setFlipped(false); setDetailOpen(false); setInfoOpen(false);
      setShowExampleTranslation(false); setExampleTranslation("");
      setNextDueAt((previous) => !previous || Date.parse(predicted.due_at) < Date.parse(previous) ? predicted.due_at : previous);
    } catch {
      setMessage(t(language, "progressSaveFail"));
    } finally {
      reviewLock.current = false; setExiting(null); setDragX(0);
    }
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    unlockSpeech();
    if (exiting || reviewLock.current || holdingAnswerRef.current) return;
    // Don't capture swipe when tapping speaker / icons — otherwise click never fires and the card flips.
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select, .speak-btn"))
      return;
    // The finger can lift before React re-renders. The gesture ref is the source of truth.
    gestureRef.current = beginSwipe(event.clientX, performance.now());
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* The pointer already ended. */
    }
    setDragging(true);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture || exiting) return;
    const x = moveSwipe(gesture, event.clientX, performance.now());
    if (x == null) return;
    setDragX(x);
  }

  function pointerUp(event: PointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture) return;
    gestureRef.current = null;
    const node = event.currentTarget;
    if (node.hasPointerCapture?.(event.pointerId)) {
      try {
        node.releasePointerCapture(event.pointerId);
      } catch {
        /* Capture was already released. */
      }
    }
    setDragging(false);
    const result = endSwipe(gesture);
    if (!result) {
      setDragX(0);
      return;
    }
    suppressFlipUntil.current = performance.now() + 350;
    void review(result);
  }

  if (!card) {
    const filteredOutEarly = allCards.length > 0;
    const waitingForNextCard = !filteredOutEarly && !queueError && (
      holdingDeck || upcomingRef.current.length > 0 || refilling || !deckExhausted
    );
    // The next card of this sitting is not a new page. Keep the deck chrome
    // instead of "loading", "syncing your answers", or "no cards to study".
    if (waitingForNextCard) {
      return (
        <div aria-busy="true" className={learnDeckClass}>
          <header className="flex shrink-0 items-center justify-between px-1 pb-1 pt-2">
            <button
              type="button"
              aria-label={t(language, "back")}
              onPointerDown={leaveDeck}
              onClick={goHome}
              className="relative z-30 flex h-10 w-10 items-center justify-start text-[#333] transition active:scale-90"
            >
              <ChevronLeft size={30} strokeWidth={1.6} />
            </button>
            <StreakFlameBadge
              streakDays={streakDays}
              todayFires={todayFires}
              dailyGoal={DAILY_FIRE_GOAL}
              language={language}
              plan={plan}
              toLearnCount={toLearnCount}
            />
          </header>
          <div className="relative min-h-0 flex-1 overflow-hidden">
            <DeckPeek depth={2} />
            <DeckPeek depth={1} />
            <div className="absolute inset-[10px] z-10 flex items-center justify-center rounded-[24px] border border-[#E2E7ED] bg-white shadow-[0_6px_22px_rgba(38,50,56,0.09)]">
              <span className="h-1.5 w-14 overflow-hidden rounded-full bg-[#E2E8F0]">
                <span className="nav-progress-inline block h-full w-1/2 rounded-full bg-[#00AEEF]" />
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center justify-between px-2 pb-2 pt-2">
            <div className="h-10 w-10" />
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-full border border-[#E2E8F0] bg-white" />
              <div className="h-12 w-12 rounded-full border border-[#E2E8F0] bg-white" />
            </div>
            <div className="h-12 w-12 rounded-full border border-[#E2E8F0] bg-white" />
          </div>
        </div>
      );
    }

    const emptyDeck = allCards.length === 0;
    const filteredOut = !emptyDeck && cards.length === 0;
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[#EEF2F6] text-[#6B7280]">
          <BookOpen size={36} strokeWidth={1.7} />
        </div>
        <h1 className="mt-6 text-2xl font-bold text-[#1A2332]">
          {queueError ? (language === "tr" ? "Kartlar yüklenemedi" : "Could not load cards") : t(language, "learnQueueEmptyTitle")}
        </h1>
        <p className="mt-2 max-w-xs text-muted">
          {queueError ? (language === "tr" ? "İlerlemen korunuyor. Yeniden deneyebilirsin." : "Your progress is safe. Please retry.") : (
            <>
              {nextDueAt ? (
                <span className="block">
                  {`${language === "tr" ? "Sonraki tekrar" : "Next review"}: ${new Date(nextDueAt).toLocaleTimeString(language === "tr" ? "tr-TR" : "en-GB", { hour: "2-digit", minute: "2-digit" })}`}
                </span>
              ) : null}
              {newRemaining === 0 ? <span className="mt-1 block">{t(language, "learnDailyNewDone")}</span> : null}
              {!nextDueAt && newRemaining !== 0 ? t(language, "learnQueueEmptyHint") : null}
            </>
          )}
        </p>
        {message ? <p role="alert" className="mt-3 text-sm text-red-700">{message}</p> : null}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button type="button" className="tap-target border border-border" onClick={() => { setQueueError(false); setDeckExhausted(false); setRetryQueue((n) => n + 1); }}>{t(language, "retry")}</button>
          {undoStack.length ? <button type="button" disabled={savingReview || syncPending > 0} className="tap-target border border-border" onClick={() => void undo()}>{language === "tr" ? "Geri al" : "Undo"}</button> : null}
          {emptyDeck ? (
            <Link
              href="/cards/new"
              prefetch
              onPointerDown={() => {
                stopSpeech();
                router.prefetch("/cards/new");
              }}
              className="duo-btn !mt-0 inline-flex w-44 items-center justify-center"
            >
              {t(language, "addWordsCta")}
            </Link>
          ) : null}
          {filteredOut ? (
            <button
              type="button"
              onClick={() => setOptionsOpen(true)}
              className="rounded-full border border-border bg-white px-5 py-2.5 text-sm font-medium text-[#555]"
            >
              <Settings size={18} className="mr-2 inline" />
              {t(language, "options")}
            </button>
          ) : null}
          <button type="button" onPointerDown={leaveDeck} onClick={goHome} className="duo-btn !mt-0 w-40">
            {t(language, "home")}
          </button>
        </div>
        <LearnOptionsModal
          open={optionsOpen}
          onClose={() => setOptionsOpen(false)}
          canUndo={undoStack.length > 0 && syncPending === 0 && !savingReview}
          onUndo={() => void undo()}
          onFilterChange={handleFilterChange}
        />
      </div>
    );
  }

  return (
    <div className={learnDeckClass}>
      <header className="relative z-30 flex shrink-0 items-center justify-between px-1 pb-1 pt-2">
        <button
          type="button"
          aria-label={t(language, "back")}
          onPointerDown={leaveDeck}
          onClick={goHome}
          className="flex h-10 w-10 items-center justify-start text-[#333] transition active:scale-90"
        >
          <ChevronLeft size={30} strokeWidth={1.6} />
        </button>
        <StreakFlameBadge
          streakDays={streakDays}
          todayFires={todayFires}
          dailyGoal={DAILY_FIRE_GOAL}
          language={language}
          plan={plan}
          toLearnCount={toLearnCount}
        />
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {cards[index + 2] ? <DeckPeek depth={2} /> : null}
        {cards[index + 1] ? <DeckPeek depth={1} /> : null}
        <div
          key={card.id}
          data-learn-card={card.id}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
          onLostPointerCapture={pointerUp}
          onClick={(event) => {
            if (performance.now() < suppressFlipUntil.current || reviewLock.current) return;
            if (
              (event.target as HTMLElement | null)?.closest(
                "button, a, .speak-btn, input, textarea"
              )
            )
              return;
            if (Math.abs(dragX) < 8 && !exiting) {
              onInteract?.();
              setFlipped((value) => {
                const next = !value;
                if (next) playCardWord(reverse);
                return next;
              });
            }
          }}
          style={{
            transform: `translateX(${dragX}px) rotate(${dragX / 28}deg)`,
            opacity: exiting ? 0 : 1,
            transition: dragging
              ? "none"
              : "transform 160ms cubic-bezier(.2,.9,.3,1), opacity 160ms cubic-bezier(.2,.9,.3,1)",
          }}
          className="absolute inset-[10px] z-10 cursor-grab select-none touch-none active:cursor-grabbing"
        >
          <div
            className="relative h-full w-full [transform-style:preserve-3d]"
            style={{
              transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
              transition: "transform 360ms cubic-bezier(.2,.75,.25,1)",
            }}
          >
            <div
              className={`absolute inset-0 flex flex-col overflow-hidden rounded-[24px] border border-[#E2E7ED] bg-white px-6 py-8 text-center shadow-[0_6px_22px_rgba(38,50,56,0.09)] [backface-visibility:hidden] ${flipped ? "pointer-events-none" : ""}`}
            >
              <div className="flex min-h-0 flex-1 items-center justify-center">
                <div className="-translate-y-2">
                  {options.showImages ? (
                    <CardFaceIcon
                      iconKey={enriched?.iconKey}
                      target={card.target}
                      meaningHint={
                        card.translation ||
                        enriched?.translation ||
                        enriched?.definitionTurkish ||
                        enriched?.definition ||
                        card.definition
                      }
                      partOfSpeech={enriched?.partOfSpeech}
                      size="front"
                    />
                  ) : (
                    <div className="h-10" aria-hidden />
                  )}
                  <div
                    className={`mx-auto w-full max-w-[20rem] ${options.showImages ? "mt-8" : "mt-4"}`}
                  >
                    <CenteredWord
                      text={
                        typingOpen
                          ? "•".repeat(Math.max(3, Math.min(12, card.target.length)))
                          : reverse ? card.translation || card.target : card.target
                      }
                      speakText={reverse ? card.translation || card.target : card.target}
                      rate={rate}
                      lang={reverse ? appLangToSpeechLang(nativeLanguage || "tr") : speakLang}
                    />
                    <p className="mt-2 min-h-[18px] w-full text-center font-mono text-[13px] tracking-wide text-[#9AA3AD]">
                      {typingOpen
                        ? "\u00A0"
                        : !reverse && options.showPronunciation && phonetic
                          ? phonetic
                          : "\u00A0"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div
              className={`absolute inset-0 flex flex-col items-center overflow-hidden rounded-[24px] border border-[#E2E7ED] bg-white px-5 py-5 text-center shadow-[0_6px_22px_rgba(38,50,56,0.09)] [backface-visibility:hidden] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${flipped ? "" : "pointer-events-none"}`}
              style={{
                transform: "rotateY(180deg)",
                // Center when it fits; if it would overflow, pin to the top (no scrollbar).
                justifyContent: "safe center",
              }}
            >
              <div className="flex w-full max-w-full flex-col items-center">
                {options.showImages ? (
                  <div className="mb-3 flex shrink-0 justify-center">
                    <CardFaceIcon
                      iconKey={enriched?.iconKey}
                      target={card.target}
                      meaningHint={
                        card.translation ||
                        enriched?.translation ||
                        enriched?.definitionTurkish ||
                        enriched?.definition ||
                        card.definition
                      }
                      partOfSpeech={enriched?.partOfSpeech}
                      size="back"
                    />
                  </div>
                ) : null}

                {/* TR + EN centers share the card axis; speaker hangs left of EN only. */}
                <div className="mx-auto w-full max-w-[20rem]">
                  <p className="text-center text-[14px] font-medium leading-5 text-[#7A8792]">
                    {card.translation || "—"}
                  </p>
                  <div className="mt-1.5">
                    <CenteredWord
                      text={
                        typingOpen
                          ? "•".repeat(Math.max(3, Math.min(12, card.target.length)))
                          : card.target
                      }
                      speakText={card.target}
                      rate={rate}
                      lang={speakLang}
                    />
                  </div>
                  <p className="mt-0.5 min-h-[15px] w-full text-center font-mono text-[12px] tracking-wide text-[#9AA3AD]">
                    {typingOpen
                      ? "\u00A0"
                      : options.showPronunciation && phonetic
                        ? phonetic
                        : "\u00A0"}
                  </p>
                </div>

                <div className="mx-auto my-1.5 h-1 w-8 rounded-full bg-[#E5EBF0]" />

                {/* Natural height — never a side scrollbar; overflow handled by safe-center above */}
                <div className="w-full">
                  {card.example ? (
                    <CenteredSpeakText
                      text={card.example}
                      rate={exampleRate}
                      lang={speakLang}
                      fontSize={14.5}
                      textClassName="font-medium leading-[1.5] tracking-[-0.01em] text-[#4A4A4A]"
                      label="Cümleyi dinle"
                      footer={
                        showExampleTranslation && exampleTranslation ? (
                          <p className="mx-auto mt-1.5 max-w-[20rem] px-7 text-center text-[13px] leading-5 text-[#8A8A8A]">
                            {exampleTranslation}
                          </p>
                        ) : null
                      }
                    />
                  ) : null}
                </div>

                <CardIcons
                  cardId={card.id}
                  translating={translatingExample}
                  onDefinition={() => setDetailOpen(true)}
                  onTranslation={() => {
                    void toggleExampleTranslation();
                  }}
                  onInfo={() => setInfoOpen(true)}
                />
              </div>
            </div>
          </div>
        </div>

        <div
          className="pointer-events-none absolute -left-1 top-24 z-20 rounded-xl bg-red-500 px-3 py-2 text-xs font-bold text-white"
          style={{
            opacity: dragX < -20 ? Math.min(1, Math.abs(dragX) / 70) : 0,
          }}
        >
          {t(language, "studyAgain")}
        </div>
        <div
          className="pointer-events-none absolute -right-1 top-24 z-20 rounded-xl bg-green-500 px-3 py-2 text-xs font-bold text-white"
          style={{ opacity: dragX > 20 ? Math.min(1, dragX / 70) : 0 }}
        >
          {t(language, "gotIt")}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between px-2 pb-2 pt-2">
        <button
          type="button"
          aria-label={t(language, "options")}
          onClick={() => setOptionsOpen(true)}
          className="flex h-10 w-10 items-center justify-center text-[#9AA3AD]"
        >
          <Settings size={24} strokeWidth={1.55} />
        </button>
        <div className="flex items-center gap-4">
          <button
            type="button"
            aria-label={t(language, "spellingCheck")}
            aria-pressed={typingOpen}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              if (typingOpen) closeTypingCheck();
              else openTypingCheck();
            }}
            className={`flex h-12 w-12 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#9AA3AD] shadow-sm transition ${
              typingOpen
                ? "!border-[#42A5F5] !bg-[#E3F2FD] !text-[#1E88E5]"
                : ""
            }`}
          >
            <Keyboard size={22} strokeWidth={1.55} />
          </button>
          <button
            type="button"
            aria-label={t(language, "pronunciationCheck")}
            aria-pressed={recording}
            onClick={openPronunciationCheck}
            className={`flex h-12 w-12 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#9AA3AD] shadow-sm transition ${
              recording
                ? "speak-mic-listening !border-[#42A5F5] !bg-[#E3F2FD] !text-[#1E88E5]"
                : ""
            }`}
          >
            <Mic size={22} strokeWidth={1.55} />
          </button>
        </div>
        <Link
          href="/cards/new"
          prefetch
          aria-label={t(language, "addWord")}
          onPointerDown={(event) => {
            event.stopPropagation();
            stopSpeech();
            router.prefetch("/cards/new");
          }}
          onClick={(event) => event.stopPropagation()}
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#555] shadow-sm transition active:scale-[0.92] active:bg-[#F0F4F8]"
        >
          <Plus size={26} strokeWidth={1.7} />
        </Link>
      </div>

      {message && (
        <p role="alert" className="pb-2 text-center text-sm text-red-600">
          {message}
        </p>
      )}
      <WordDetailModal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        word={detailWord}
        prefetched={card ? dictByTarget[card.target] : null}
        onEnriched={(target, data) => {
          fetchedDict.current.add(target);
          setDictByTarget((current) => ({ ...current, [target]: data }));
          if (englishStudy && card?.target === target && hasThreeExamples(data)) {
            const notes = writeCardContent(card.notes, { target, nativeLanguage: nativeLanguage || "tr", definitionTurkish: data.definitionTurkish || "", examples: (data.examples || []).map((ex) => ({ english: ex.english || "", turkish: ex.turkish || "" })) });
            void fetch(`/api/cards/${card.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notes }) });
          }
        }}
      />
      {infoOpen && card ? (
        <CardInfoChat
          key={`${card.id}-${infoKey}`}
          cardId={card.id}
          target={card.target}
          translation={card.translation}
          learnCard={card}
          onClose={() => {
            setInfoOpen(false);
            setInfoKey((n) => n + 1);
          }}
        />
      ) : null}
      <LearnOptionsModal
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        canUndo={undoStack.length > 0 && syncPending === 0 && !savingReview}
        onUndo={() => void undo()}
        onFilterChange={handleFilterChange}
      />
      <PronunciationResult
        open={Boolean(pronResult) && !typingOpen}
        score={pronResult?.score ?? 0}
        heard={pronResult?.heard}
        remainingTries={pronResult?.remaining ?? pronTries}
        language={language}
        onClose={() => setPronResult(null)}
      />
      {card ? (
        <TypingCheck
          open={typingOpen}
          target={card.target}
          translation={card.translation}
          example={card.example}
          iconKey={dictByTarget[card.target]?.iconKey}
          meaningHint={
            card.translation ||
            dictByTarget[card.target]?.translation ||
            dictByTarget[card.target]?.definitionTurkish ||
            dictByTarget[card.target]?.definition ||
            card.definition
          }
          partOfSpeech={dictByTarget[card.target]?.partOfSpeech}
          language={language}
          lang={speakLang}
          rate={rate}
          draft={typingDraft}
          onDraftChange={setTypingDraft}
          result={typingResult}
          onClose={closeTypingCheck}
          onSubmit={submitTypingCheck}
          onClearResult={() => {
            setTypingResult(null);
            setTypingDraft("");
          }}
          onDefinition={() => setDetailOpen(true)}
          onEdit={() => {
            closeTypingCheck();
            window.location.assign(`/cards/${card.id}/edit`);
          }}
        />
      ) : null}
      <VoiceRecordBar
        open={recording}
        language={language}
        sttLanguage="en"
        prompt={card?.target}
        onCancel={() => setRecording(false)}
        onTranscript={handlePronunciationTranscript}
        onError={(message) => flash(message)}
      />
    </div>
  );
}

/**
 * Study deck frame. The tab shell already pads 1.5rem vertically.
 * viewport-fit:cover makes 100dvh run under the system nav, which is why the
 * bottom controls disappear only on phones with a safe-area inset.
 */
export const learnDeckClass =
  "mx-auto flex h-[calc(100dvh-1.5rem-env(safe-area-inset-bottom,0px))] max-h-[calc(100dvh-1.5rem-env(safe-area-inset-bottom,0px))] w-full max-w-[420px] flex-col overflow-hidden bg-[#F5F7FA] px-3 sm:px-4";

function defaultSafeOptions(): LearnOptions {
  return {
    sound: true,
    accent: "US",
    kuSpeaker: "kurmanji_6",
    showPronunciation: true,
    showImages: true,
    slowAudio: false,
    filter: "all",
  };
}

function CardIcons({
  cardId,
  translating,
  onDefinition,
  onTranslation,
  onInfo,
}: {
  cardId: string;
  translating?: boolean;
  onDefinition: () => void;
  onTranslation: () => void;
  onInfo: () => void;
}) {
  function stop(event: SyntheticEvent) {
    event.stopPropagation();
  }
  return (
    <div
      className="relative z-20 mt-3 flex shrink-0 items-center justify-center gap-1 text-[#64B5F6]"
      onPointerDown={stop}
      onClick={stop}
    >
      <button
        type="button"
        aria-label="Sözlük"
        onPointerDown={stop}
        onClick={(event) => {
          stop(event);
          onDefinition();
        }}
        className="flex h-10 w-10 items-center justify-center transition active:scale-85"
      >
        <BookOpen size={20} strokeWidth={1.7} />
      </button>
      <button
        type="button"
        aria-label="Çeviri"
        aria-busy={translating || undefined}
        disabled={translating}
        onPointerDown={stop}
        onClick={(event) => {
          stop(event);
          onTranslation();
        }}
        className="flex h-10 w-10 items-center justify-center transition active:scale-85 disabled:opacity-70"
      >
        {translating ? (
          <LoaderCircle
            size={20}
            strokeWidth={1.9}
            className="animate-spin text-[#64B5F6]"
          />
        ) : (
          <Languages size={20} strokeWidth={1.7} />
        )}
      </button>
      <button
        type="button"
        aria-label="Yorum"
        onPointerDown={stop}
        onClick={(event) => {
          stop(event);
          onInfo();
        }}
        className="flex h-10 w-10 items-center justify-center transition active:scale-85"
      >
        <MessageCircleMore size={20} strokeWidth={1.7} />
      </button>
      <Link
        href={`/cards/${cardId}/edit`}
        aria-label="Düzenle"
        onPointerDown={stop}
        onClick={stop}
        className="flex h-10 w-10 items-center justify-center transition active:scale-85"
      >
        <Pencil size={20} strokeWidth={1.7} />
      </Link>
    </div>
  );
}
