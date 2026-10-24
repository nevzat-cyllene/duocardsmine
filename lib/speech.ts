import { accentToLang, readLearnOptions, type Accent } from "@/lib/learn-options";
import { speechLangToVoiceKey, type SpeechVoiceKey } from "@/lib/speech-lang";

let cachedVoice: SpeechSynthesisVoice | null | undefined;
let cachedAccent: Accent | null = null;
let currentAudio: HTMLAudioElement | null = null;
let sharedAudio: HTMLAudioElement | null = null;
let sharedAudioUrl = "";
let currentBufferSource: AudioBufferSourceNode | null = null;
let unlockAudio: HTMLAudioElement | null = null;
let speakToken = 0;
let audioUnlocked = false;

const audioUrlCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
const MAX_AUDIO_CACHE = 80;
// Bump this whenever the server-side synthesis protocol changes so stale
// browser responses cannot survive an Edge rollout.
const SPEECH_VERSION = "v28-edge-api";
// Edge normally responds in 2–5 seconds. This leaves room for a cold request
// without keeping a card silent through the former 16-second wait.
const FETCH_TIMEOUT_MS = 7_500;
const SILENT_WAV =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

function normLang(lang: string) {
  return (lang || "").toLowerCase().replace(/_/g, "-");
}

function isUsLocale(lang: string) {
  const value = normLang(lang);
  return value.startsWith("en-us") || value === "en";
}

function isUkLocale(lang: string) {
  const value = normLang(lang);
  return value.startsWith("en-gb") || value.startsWith("en-uk");
}

function isClearlyFemale(voice: SpeechSynthesisVoice) {
  const name = voice.name.toLowerCase();
  return (
    /\bfemale\b/.test(name) ||
    /\bwoman\b/.test(name) ||
    /\bgirl\b/.test(name) ||
    /(zira|samantha|susan|hazel|libby|sonia|serena|kate|kimberly|kendra|nicole|salli|joanna|amy|emma|aria|jenny|sara|ivy|michelle|linda|heather|karen|moira|tessa|fiona|veena|raveena)/.test(name)
  );
}

function isClearlyMale(voice: SpeechSynthesisVoice) {
  const name = voice.name.toLowerCase();
  return (
    /\bmale\b/.test(name) ||
    /(andrew|guy|davis|christopher|eric|tony|steffan|ryan|thomas|george|roger|daniel|david|mark|james|alex|fred|microsoft david|google us english male|google uk english male)/.test(name)
  );
}

function scoreVoice(voice: SpeechSynthesisVoice, accent: Accent) {
  const name = voice.name.toLowerCase();
  const lang = normLang(voice.lang);
  let score = 0;

  if (accent === "US") {
    if (lang.startsWith("en-us")) score += 100;
    else if (lang === "en") score += 20;
    else if (isUkLocale(lang) || lang.startsWith("en-au")) score -= 120;
  } else {
    if (isUkLocale(lang)) score += 100;
    else if (lang === "en") score += 20;
    else if (lang.startsWith("en-us")) score -= 120;
  }

  const matureMale =
    accent === "US"
      ? ["andrew", "guy", "davis", "christopher", "eric", "tony", "steffan", "google us english male", "microsoft david", "alex", "mark", "david"]
      : ["ryan", "thomas", "george", "roger", "daniel", "google uk english male", "microsoft george"];

  for (const hint of matureMale) {
    if (name.includes(hint)) {
      score += 140;
      break;
    }
  }
  if (isClearlyMale(voice)) score += 80;
  if (name.includes("natural") || name.includes("neural") || name.includes("online")) score += 40;

  const avoid = [
    "justin", "kevin", "ivy", "joey", "salli", "joanna", "amy", "emma",
    "aria", "jenny", "sara", "zira", "samantha", "susan", "hazel",
    "libby", "sonia", "serena", "kate", "kimberly", "kendra", "nicole",
    "female", "woman", "girl", "child", "michelle", "linda",
  ];
  for (const hint of avoid) {
    if (name.includes(hint)) {
      score -= 200;
      break;
    }
  }
  if (isClearlyFemale(voice)) score -= 250;
  return score;
}

function pickVoice(accent: Accent): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  if (cachedVoice !== undefined && cachedAccent === accent) return cachedVoice;
  const all = window.speechSynthesis.getVoices().filter((voice) => normLang(voice.lang).startsWith("en"));
  if (!all.length) {
    cachedVoice = null;
    cachedAccent = accent;
    return null;
  }
  const preferred = all.filter((voice) => (accent === "US" ? isUsLocale(voice.lang) : isUkLocale(voice.lang)));
  const pool = preferred.length ? preferred : all;
  const ranked = [...pool].sort((a, b) => scoreVoice(b, accent) - scoreVoice(a, accent));
  const male = ranked.filter((voice) => isClearlyMale(voice));
  const withoutFemale = ranked.filter((voice) => !isClearlyFemale(voice));
  // Prefer an explicit male voice. If the OS only has female English voices, stay silent
  // rather than speaking with Zira — Andrew will replace when the fetch lands.
  cachedVoice = male[0] || withoutFemale[0] || null;
  cachedAccent = accent;
  return cachedVoice;
}

function ensureVoicesLoaded() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  if (window.speechSynthesis.getVoices().length) return;
  window.speechSynthesis.addEventListener("voiceschanged", () => {
    cachedVoice = undefined;
    cachedAccent = null;
  }, { once: true });
}

function pageAllowsSpeech() {
  if (typeof document === "undefined") return false;
  return document.visibilityState === "visible";
}

export function clearSpeechVoiceCache() {
  cachedVoice = undefined;
  cachedAccent = null;
}

export function listEnglishVoices(accent?: Accent) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  ensureVoicesLoaded();
  const voices = window.speechSynthesis.getVoices().filter((voice) => normLang(voice.lang).startsWith("en"));
  if (!accent) return voices;
  return [...voices].sort((a, b) => scoreVoice(b, accent) - scoreVoice(a, accent));
}

export function spokenText(value: string) {
  return value.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
}

export function unlockSpeech() {
  if (typeof window === "undefined") return;
  if ("speechSynthesis" in window) {
    try { window.speechSynthesis.resume(); } catch { /* ignore */ }
  }
  if (audioUnlocked) return;
  // Prefer unlocking the shared element used for neural playback — a different
  // Audio() does not satisfy autoplay policy for the speaker that actually plays.
  const shared = getSharedAudio();
  const target = shared || (() => {
    if (!unlockAudio) {
      unlockAudio = new Audio(SILENT_WAV);
      unlockAudio.preload = "auto";
    }
    return unlockAudio;
  })();
  const unlockingShared = target === shared;
  if (unlockingShared && sharedAudioUrl && sharedAudioUrl !== SILENT_WAV) {
    // Already has a real clip queued — just mark unlocked; play() will use gesture.
    audioUnlocked = true;
    return;
  }
  target.muted = true;
  if (unlockingShared) {
    target.src = SILENT_WAV;
    sharedAudioUrl = SILENT_WAV;
  }
  void target.play().then(() => {
    // The real TTS clip may have been assigned while the silent unlock was
    // resolving. Never pause that clip or clear its source here.
    const stillUnlockClip = !unlockingShared || sharedAudioUrl === SILENT_WAV;
    if (stillUnlockClip) {
      target.pause();
      try { target.currentTime = 0; } catch { /* ignore */ }
      if (unlockingShared) {
        sharedAudioUrl = "";
        try {
          target.removeAttribute("src");
          target.load();
        } catch {
          /* ignore */
        }
      }
    }
    target.muted = false;
    audioUnlocked = true;
  }).catch(() => {
    target.muted = false;
    if (unlockingShared && sharedAudioUrl === SILENT_WAV) sharedAudioUrl = "";
    audioUnlocked = true;
  });
}

function stopAll() {
  if (typeof window === "undefined") return;
  if ("speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
      // Some Android WebViews ignore the first cancel while speaking.
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }
  const pauseEl = (audio: HTMLAudioElement | null) => {
    if (!audio) return;
    audio.onended = null;
    audio.onerror = null;
    audio.oncanplay = null;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      /* ignore */
    }
  };
  if (currentAudio) {
    const audio = currentAudio;
    currentAudio = null;
    pauseEl(audio);
  }
  pauseEl(sharedAudio);
  if (currentBufferSource) {
    try {
      currentBufferSource.stop();
    } catch {
      /* ignore */
    }
    currentBufferSource = null;
  }
}

/** Stop any in-flight / playing TTS (route change, tab hide, session unmount). */
export function stopSpeech() {
  if (typeof window === "undefined") return;
  speakToken += 1;
  stopAll();
}

if (typeof window !== "undefined") {
  ensureVoicesLoaded();
  // Never let TTS keep playing after the user leaves the tab/app.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") stopSpeech();
  });
  window.addEventListener("pagehide", () => stopSpeech());
}

function pickBrowserVoiceForLang(lang: string): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  ensureVoicesLoaded();
  const prefix = normLang(lang).split("-")[0] || "en";
  const voices = window.speechSynthesis.getVoices();
  const match = voices.filter((v) => normLang(v.lang).startsWith(prefix));
  if (!match.length) return null;
  if (prefix === "en") return null; // English uses pickVoice (male neural bridge)
  return match[0] || null;
}

function speakBrowserFallback(value: string, options?: { lang?: string; rate?: number }, accent?: Accent) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  ensureVoicesLoaded();
  const settings = readLearnOptions();
  const lang = normLang(options?.lang || "");
  const prefix = lang.split("-")[0];

  // Kurdish: only a real ku voice — never silent English substitute.
  if (prefix === "ku") {
    return speakKuBrowser(value, options);
  }

  // English: never use OS/robot voices — Andrew neural only (silence if fetch fails).
  if (!prefix || prefix === "en") {
    const voice = pickVoice(accent || settings.accent);
    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = options?.lang || (accent === "UK" ? "en-GB" : "en-US");
    utterance.rate = options?.rate ?? (settings.slowAudio ? 0.65 : 0.88);
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
    return true;
  }

  // Non-English: matching OS voice only when neural fails.
  const voice = pickBrowserVoiceForLang(lang || prefix);
  const utterance = new SpeechSynthesisUtterance(value);
  utterance.lang = options?.lang || lang || prefix;
  utterance.rate = options?.rate ?? (settings.slowAudio ? 0.65 : 0.88);
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
  return true;
}

/** Neural audio already baked at Edge rate — keep element rate at 1 to avoid MP3 stretch stutter. */
function playbackRate(_options?: { rate?: number }) {
  return 1;
}

function edgeRateParam(options?: { rate?: number }) {
  const settings = readLearnOptions();
  const requested = options?.rate ?? (settings.slowAudio ? 0.65 : 0.92);
  if (requested <= 0.75 || settings.slowAudio) return "slow";
  // Near-natural rate for longer lines (examples) — Edge -8% on long MP3s can warble on mobile.
  if (requested >= 0.98) return "+0%";
  return "-8%";
}

function getSharedAudio() {
  if (typeof window === "undefined") return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = "auto";
  }
  return sharedAudio;
}

/** Fire-and-forget playback via one reused element — fastest path for cache hits. */
function playBlobUrl(
  url: string,
  token: number,
  value: string,
  options?: { lang?: string; rate?: number },
  accent?: Accent,
  retried = false,
) {
  if (token !== speakToken || !pageAllowsSpeech()) return;
  const audio = getSharedAudio() || new Audio();
  try {
    audio.pause();
  } catch {
    /* ignore */
  }
  audio.onended = null;
  audio.onerror = null;
  audio.playbackRate = 1;
  // Only reassign src when it changed — avoids redundant network/decode work.
  if (sharedAudioUrl !== url) {
    audio.src = url;
    sharedAudioUrl = url;
  } else {
    try {
      audio.currentTime = 0;
    } catch {
      /* ignore */
    }
  }
  currentAudio = audio;
  audio.onended = () => {
    if (currentAudio === audio) currentAudio = null;
  };
  audio.onerror = () => {
    if (currentAudio === audio) currentAudio = null;
    if (token !== speakToken) return;
    if (retried) {
      speakBrowserFallback(value, options, accent);
      return;
    }
    const lang = normLang(options?.lang || "");
    // English: never robot — one neural re-fetch then silence.
    if (lang.startsWith("en") || !lang) {
      audioUrlCache.delete(cacheKeyFor(value, resolveVoiceKey(options), edgeRateParam(options)));
      void fetchNeuralUrl(value, resolveVoiceKey(options), options).then((retryUrl) => {
        if (token !== speakToken || !pageAllowsSpeech()) return;
        if (!retryUrl) {
          speakBrowserFallback(value, options, accent);
          return;
        }
        playBlobUrl(retryUrl, token, value, options, accent, true);
      });
      return;
    }
    speakBrowserFallback(value, options, accent);
  };
  void audio.play().catch(() => {
    // Autoplay can reject before unlock finishes — retry play once, never robot for EN.
    if (token !== speakToken) return;
    void audio.play().catch(() => {
      const lang = normLang(options?.lang || "");
      if (lang.startsWith("en") || !lang) {
        speakBrowserFallback(value, options, accent);
        return;
      }
      if (token === speakToken) speakBrowserFallback(value, options, accent);
    });
  });
}

function rememberAudioUrl(key: string, url: string) {
  if (audioUrlCache.has(key)) {
    const old = audioUrlCache.get(key);
    if (old && old !== url) URL.revokeObjectURL(old);
  }
  audioUrlCache.set(key, url);
  while (audioUrlCache.size > MAX_AUDIO_CACHE) {
    const first = audioUrlCache.keys().next().value;
    if (!first) break;
    const stale = audioUrlCache.get(first);
    audioUrlCache.delete(first);
    if (stale) URL.revokeObjectURL(stale);
  }
}

function resolveVoiceKey(options?: { lang?: string }): SpeechVoiceKey {
  const settings = readLearnOptions();
  const accent: Accent = settings.accent === "UK" ? "UK" : "US";
  return speechLangToVoiceKey(options?.lang, accent);
}

/** English accent only — used for browser male-voice bridge on EN playback. */
function resolveAccent(options?: { lang?: string }): Accent {
  const key = resolveVoiceKey(options);
  if (key === "UK") return "UK";
  return "US";
}

function cacheKeyFor(value: string, voiceKey: SpeechVoiceKey, rateKey: string) {
  const ku = voiceKey === "KU" ? `|${readLearnOptions().kuSpeaker}` : "";
  return `${SPEECH_VERSION}|${voiceKey}${ku}|${rateKey}|${value}`;
}

function speechUrl(
  value: string,
  voiceKey: SpeechVoiceKey,
  rateKey: string,
  lang?: string,
  bill = false,
) {
  const params = new URLSearchParams({
    text: value,
    accent: voiceKey,
    rate: rateKey,
    v: SPEECH_VERSION,
  });
  if (lang) params.set("lang", lang);
  if (voiceKey === "KU") {
    params.set("speaker", readLearnOptions().kuSpeaker);
    // Only intentional speaker taps consume free Kurmanji API quota.
    if (bill) params.set("bill", "1");
  }
  return `/api/speech?${params.toString()}`;
}

function isAudioBlob(blob: Blob, contentType: string) {
  if (blob.size < 400) return false;
  const type = (contentType || blob.type || "").toLowerCase();
  if (
    type.includes("audio") ||
    type.includes("mpeg") ||
    type.includes("wav") ||
    type.includes("octet-stream")
  ) {
    return true;
  }
  return blob.size >= 800;
}

async function fetchNeuralUrl(
  value: string,
  voiceKey: SpeechVoiceKey,
  options?: { lang?: string; rate?: number; bill?: boolean },
): Promise<string | null> {
  const rateKey = edgeRateParam(options);
  const key = cacheKeyFor(value, voiceKey, rateKey);
  const hit = audioUrlCache.get(key);
  if (hit) return hit;

  // KU manual tap (bill): join an in-flight free prefetch instead of starting a
  // second kurdishtts synth. Same as a cache hit — no duplicate API wait.
  // EN / other voices: unchanged keys and fetch behavior.
  const bill = Boolean(options?.bill && voiceKey === "KU");
  if (bill) {
    const freeInflight = inflight.get(key);
    if (freeInflight) return freeInflight;
  }
  const inflightKey = bill ? `${key}|bill` : key;
  const existing = inflight.get(inflightKey);
  if (existing) return existing;

  const work = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(speechUrl(value, voiceKey, rateKey, options?.lang, bill), {
        // The route marks successful MP3s immutable and every error no-store.
        // Reuse valid audio across reloads instead of regenerating familiar cards.
        cache: "default",
        signal: controller.signal,
      });
      if (response.status === 402) {
        window.dispatchEvent(new CustomEvent("duocards:quota-exceeded"));
        return null;
      }
      if (!response.ok) return null;
      const contentType = response.headers.get("content-type") || "";
      if (!/audio|mpeg|octet-stream/i.test(contentType) && !contentType.includes("wav")) {
        return null;
      }
      const blob = await response.blob();
      if (!isAudioBlob(blob, contentType)) return null;
      const url = URL.createObjectURL(blob);
      rememberAudioUrl(key, url);
      return url;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
      inflight.delete(inflightKey);
    }
  })();

  inflight.set(inflightKey, work);
  return work;
}

export function prefetchSpeech(rawValue: string, options?: { lang?: string; rate?: number }) {
  const value = spokenText(rawValue || "");
  if (!value || typeof window === "undefined") return Promise.resolve(null);
  const settings = readLearnOptions();
  if (!settings.sound) return Promise.resolve(null);
  const voiceKey = resolveVoiceKey(options);
  return fetchNeuralUrl(value, voiceKey, options);
}

export async function prefetchSpeechQueue(
  rawValues: string[],
  options?: { lang?: string; rate?: number },
) {
  const unique = [...new Set(rawValues.map(spokenText).filter(Boolean))];
  if (!unique.length) return;
  const voiceKey = resolveVoiceKey(options);
  // Edge: sequential (parallel streams used to interleave/stutter).
  // Kurmanji: external API — warm a few in parallel so dictionary taps feel instant.
  if (voiceKey === "KU") {
    const batch = 3;
    for (let i = 0; i < unique.length; i += batch) {
      await Promise.all(unique.slice(i, i + batch).map((value) => prefetchSpeech(value, options)));
    }
    return;
  }
  for (const value of unique) {
    await prefetchSpeech(value, options);
  }
}

function playBlobUrlAwait(
  url: string,
  token: number,
  value: string,
  options?: { lang?: string; rate?: number },
  accent?: Accent,
): Promise<void> {
  return new Promise((resolve) => {
    if (token !== speakToken) {
      resolve();
      return;
    }
    const audio = new Audio(url);
    audio.preload = "auto";
    // Keep 1.0 — rate is applied in Edge TTS. Stretching MP3 on mobile sounds choppy.
    audio.playbackRate = playbackRate(options);
    currentAudio = audio;
    const finish = () => {
      if (currentAudio === audio) currentAudio = null;
      resolve();
    };
    audio.onended = finish;
    audio.onerror = () => {
      finish();
      if (token === speakToken) speakBrowserFallback(value, options, accent);
    };
    const start = () => {
      void audio.play().catch(() => {
        finish();
        if (token === speakToken) speakBrowserFallback(value, options, accent);
      });
    };
    // Cached blob/data URLs are complete local files — waiting for canplaythrough
    // adds noticeable lag before Andrew starts. Play immediately.
    if (url.startsWith("blob:") || url.startsWith("data:") || audio.readyState >= 2) {
      start();
      return;
    }
    audio.oncanplay = () => {
      audio.oncanplay = null;
      if (token !== speakToken) {
        finish();
        return;
      }
      start();
    };
    audio.load();
    window.setTimeout(() => {
      if (token !== speakToken) return;
      if (currentAudio === audio && audio.paused) start();
    }, 80);
  });
}

type AudioCtxCtor = typeof AudioContext;

function getAudioCtxCtor(): AudioCtxCtor | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: AudioCtxCtor }).webkitAudioContext ||
    null
  );
}

/** Trim neural TTS pad so cloze blanks don't sit inside a long silent hole. */
function trimBounds(buffer: AudioBuffer, threshold = 0.018) {
  const data = buffer.getChannelData(0);
  let start = 0;
  let end = data.length - 1;
  while (start < data.length && Math.abs(data[start]) < threshold) start += 1;
  while (end > start && Math.abs(data[end]) < threshold) end -= 1;
  const pad = Math.floor(buffer.sampleRate * 0.012);
  start = Math.max(0, start - pad);
  end = Math.min(data.length - 1, end + pad);
  return { offset: start / buffer.sampleRate, duration: Math.max(0.04, (end - start) / buffer.sampleRate) };
}

/** Cloze-only playback: skip leading/trailing silence on each spoken chunk. */
function playBlobUrlTight(
  url: string,
  token: number,
  value: string,
  options?: { lang?: string; rate?: number },
  accent?: Accent,
): Promise<void> {
  return new Promise((resolve) => {
    if (token !== speakToken) {
      resolve();
      return;
    }
    const Ctor = getAudioCtxCtor();
    if (!Ctor) {
      void playBlobUrlAwait(url, token, value, options, accent).then(resolve);
      return;
    }

    void (async () => {
      let ctx: AudioContext | null = null;
      try {
        const response = await fetch(url);
        const raw = await response.arrayBuffer();
        if (token !== speakToken) {
          resolve();
          return;
        }
        ctx = new Ctor();
        const buffer = await ctx.decodeAudioData(raw.slice(0));
        if (token !== speakToken) {
          void ctx.close().catch(() => undefined);
          resolve();
          return;
        }
        const { offset, duration } = trimBounds(buffer);
        const rate = playbackRate(options);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;
        source.connect(ctx.destination);
        currentBufferSource = source;
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (currentBufferSource === source) currentBufferSource = null;
          void ctx?.close().catch(() => undefined);
          resolve();
        };
        source.onended = finish;
        source.start(0, offset, duration);
        window.setTimeout(finish, Math.ceil((duration / rate) * 1000) + 80);
      } catch {
        void ctx?.close().catch(() => undefined);
        void playBlobUrlAwait(url, token, value, options, accent).then(resolve);
      }
    })();
  });
}

/** Short water-drop blip for cloze blanks — never speak the answer. */
function playDropBeep(token: number): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || token !== speakToken) {
      resolve();
      return;
    }
    try {
      const Ctor = getAudioCtxCtor();
      if (!Ctor) {
        resolve();
        return;
      }
      const ctx = new Ctor();
      const now = ctx.currentTime;
      const master = ctx.createGain();
      // Tight blip (~70ms) — previous 160–180ms felt like a long blank hole.
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.2, now + 0.006);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      master.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.06);
      osc.connect(master);
      osc.start(now);
      osc.stop(now + 0.07);

      window.setTimeout(() => {
        void ctx.close().catch(() => undefined);
        resolve();
      }, 85);
    } catch {
      resolve();
    }
  });
}

async function speakSegment(
  value: string,
  token: number,
  options?: { lang?: string; rate?: number },
  _accent?: Accent,
  tight = false,
) {
  if (!value || token !== speakToken || !pageAllowsSpeech()) return;
  const voiceKey = resolveVoiceKey(options);
  const bridgeAccent = resolveAccent(options);
  const rateKey = edgeRateParam(options);
  const cached = audioUrlCache.get(cacheKeyFor(value, voiceKey, rateKey));
  if (cached) {
    // Non-cloze cache hit: fire-and-forget shared Audio (no canplaythrough wait).
    if (!tight) {
      playBlobUrl(cached, token, value, options, bridgeAccent);
      return;
    }
    await playBlobUrlTight(cached, token, value, options, bridgeAccent);
    return;
  }
  const firstAttemptAt = Date.now();
  let url = await fetchNeuralUrl(value, voiceKey, options);
  const firstAttemptMs = Date.now() - firstAttemptAt;
  if (
    (!url || !pageAllowsSpeech()) &&
    token === speakToken &&
    voiceKey !== "KU" &&
    // Do not repeat a timeout: that made the browser fallback wait twice.
    firstAttemptMs < 1_500
  ) {
    // One retry for Edge voices — avoids a single aborted fetch becoming silence forever.
    url = await fetchNeuralUrl(value, voiceKey, options);
  }
  if (token !== speakToken || !pageAllowsSpeech()) return;
  if (url) {
    if (!tight) {
      playBlobUrl(url, token, value, options, bridgeAccent);
      return;
    }
    await playBlobUrlTight(url, token, value, options, bridgeAccent);
    return;
  }
  if (token !== speakToken || !pageAllowsSpeech()) return;
  // English stays silent rather than robotic OS voice.
  speakBrowserFallback(value, options, bridgeAccent);
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, Math.min(tight ? 1800 : 4000, Math.max(tight ? 280 : 600, value.length * (tight ? 42 : 55))));
  });
}

export type SpeakResult =
  | { ok: true }
  | { ok: false; code: "EMPTY" | "DISABLED" | "KU_UNSUPPORTED" };

function pickKuVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  ensureVoicesLoaded();
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => normLang(v.lang).startsWith("ku")) ||
    voices.find((v) => /kurdish|kurmanji|sorani/i.test(v.name)) ||
    null
  );
}

/** Last-resort browser ku voice if neural API fails — never English. */
function speakKuBrowser(value: string, options?: { lang?: string; rate?: number }) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  ensureVoicesLoaded();
  const settings = readLearnOptions();
  const voice = pickKuVoice();
  if (!voice) return false;
  const utterance = new SpeechSynthesisUtterance(value);
  utterance.lang = options?.lang || voice.lang || "ku";
  utterance.rate = options?.rate ?? (settings.slowAudio ? 0.65 : 0.88);
  utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
  return true;
}

async function speakKuSegment(
  value: string,
  token: number,
  options?: { lang?: string; rate?: number; force?: boolean; auto?: boolean },
) {
  if (!value || token !== speakToken || !pageAllowsSpeech()) return { ok: true as const };
  const rateKey = edgeRateParam(options);
  // Manual speaker taps bill only on a cache miss (new Kurmanji API synth).
  // Auto flip / prefetch never bill. Cached clips never re-bill.
  const bill = Boolean(options?.force && !options?.auto);
  const cached = audioUrlCache.get(cacheKeyFor(value, "KU", rateKey));
  if (cached) {
    playBlobUrl(cached, token, value, options);
    return { ok: true as const };
  }
  const url = await fetchNeuralUrl(value, "KU", { ...options, bill });
  if (token !== speakToken || !pageAllowsSpeech()) return { ok: true as const };
  if (url) {
    playBlobUrl(url, token, value, options);
    return { ok: true as const };
  }
  if (token !== speakToken || !pageAllowsSpeech()) return { ok: true as const };
  if (speakKuBrowser(value, options)) return { ok: true as const };
  return { ok: false as const, code: "KU_UNSUPPORTED" as const };
}

/**
 * Neural TTS for EN/TR/DE/ES/FR (Edge) and KU (kurdishtts.com).
 * Kurdish never falls back to English Andrew.
 */
export function speakText(
  rawValue: string,
  options?: { lang?: string; rate?: number; force?: boolean; auto?: boolean },
): SpeakResult {
  const value = spokenText(rawValue || "");
  if (!value || typeof window === "undefined") return { ok: false, code: "EMPTY" };
  if (!pageAllowsSpeech()) return { ok: false, code: "DISABLED" };
  const settings = readLearnOptions();
  if (options?.auto && !settings.sound && !options.force) return { ok: false, code: "DISABLED" };
  if (!settings.sound && !options?.force) return { ok: false, code: "DISABLED" };

  const voiceKey = resolveVoiceKey(options);

  unlockSpeech();
  stopAll();
  const token = ++speakToken;

  if (voiceKey === "KU") {
    // Async neural + browser fallback; surface KU_UNSUPPORTED only on hard failure.
    void speakKuSegment(value, token, options).then((result) => {
      if (!result.ok && token === speakToken) {
        window.dispatchEvent(new CustomEvent("duocards:ku-tts-failed"));
      }
    });
    return { ok: true };
  }

  void speakSegment(value, token, options, resolveAccent(options));
  return { ok: true };
}

/**
 * Cloze / fill-in prompts: speak text around `___`, play a drop beep at the blank.
 * Never reads the hidden answer.
 */
export function speakClozePrompt(
  rawValue: string,
  options?: { lang?: string; rate?: number; force?: boolean },
) {
  if (typeof window === "undefined") return;
  if (!pageAllowsSpeech()) return;
  const settings = readLearnOptions();
  if (!settings.sound && !options?.force) return;

  const raw = (rawValue || "").replace(/\s+/g, " ").trim();
  if (!raw) return;

  unlockSpeech();
  stopAll();
  const token = ++speakToken;
  const accent = resolveAccent(options);
  const parts = raw.split(/_{2,}|___+/);

  void (async () => {
    for (let i = 0; i < parts.length; i += 1) {
      if (token !== speakToken || !pageAllowsSpeech()) return;
      const segment = spokenText(parts[i] || "");
      // tight=true trims TTS silence pads so the blank beep isn't surrounded by a long hole
      if (segment) await speakSegment(segment, token, options, accent, true);
      if (i < parts.length - 1) {
        if (token !== speakToken || !pageAllowsSpeech()) return;
        await playDropBeep(token);
      }
    }
  })();
}
