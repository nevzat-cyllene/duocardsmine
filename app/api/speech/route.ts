import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Edge neural voices — male preferred where available. */
const VOICES = {
  US: "en-US-AndrewNeural",
  UK: "en-GB-RyanNeural",
  TR: "tr-TR-AhmetNeural",
  DE: "de-DE-ConradNeural",
  ES: "es-ES-AlvaroNeural",
  FR: "fr-FR-HenriNeural",
} as const;

type VoiceKey = keyof typeof VOICES;

const KU_SPEAKER_DEFAULT = process.env.KURDISHTTS_SPEAKER_ID || "kurmanji_6";
const KU_ALLOWED = new Set(["kurmanji_6", "kurmanji_12"]);
const KU_MODEL = "v3";
const KU_TTS_URL = "https://www.kurdishtts.com/api/tts-proxy";

class QuotaError extends Error {
  constructor(message = "QUOTA_EXCEEDED") {
    super(message);
    this.name = "QuotaError";
  }
}

function resolveKuSpeaker(raw: string | null) {
  const value = (raw || "").trim();
  if (KU_ALLOWED.has(value)) return value;
  return KU_ALLOWED.has(KU_SPEAKER_DEFAULT) ? KU_SPEAKER_DEFAULT : "kurmanji_6";
}

const audioCache = new Map<string, { bytes: Buffer; at: number; contentType: string }>();
const pending = new Map<string, Promise<{ bytes: Buffer; contentType: string }>>();
/** One in-flight Edge stream per voice — concurrent toStream corrupts audio (choppy/stutter). */
const voiceQueues = new Map<string, Promise<unknown>>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 6;
const MAX_ENTRIES = 80;
const SYNTH_TIMEOUT_MS = 12_000;
const KU_SYNTH_TIMEOUT_MS = 18_000;
const MIN_AUDIO_BYTES = 600;

/** Keep one live Edge socket per voice — setMetadata alone is ~5s cold. */
const clients = new Map<string, MsEdgeTTS>();
const clientReady = new Map<string, Promise<MsEdgeTTS>>();

function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(Buffer.concat(chunks));
    };
    stream.on("data", (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    stream.on("end", () => finish());
    stream.on("error", (err) => finish(err instanceof Error ? err : new Error(String(err))));
  });
}

function withTimeout<T>(work: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error(`${label} timeout`)), ms);
    work.then(
      (value) => {
        clearTimeout(id);
        resolve(value);
      },
      (error) => {
        clearTimeout(id);
        reject(error);
      },
    );
  });
}

function remember(key: string, bytes: Buffer, contentType: string) {
  audioCache.set(key, { bytes, at: Date.now(), contentType });
  while (audioCache.size > MAX_ENTRIES) {
    const first = audioCache.keys().next().value;
    if (!first) break;
    audioCache.delete(first);
  }
}

function enqueueVoice<T>(voice: string, work: () => Promise<T>): Promise<T> {
  const prev = voiceQueues.get(voice) ?? Promise.resolve();
  const run = prev.then(work, work);
  voiceQueues.set(
    voice,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

async function getClient(voice: string): Promise<MsEdgeTTS> {
  const existing = clients.get(voice);
  if (existing) return existing;

  const warming = clientReady.get(voice);
  if (warming) return warming;

  const work = (async () => {
    const tts = new MsEdgeTTS();
    await withTimeout(
      tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3),
      SYNTH_TIMEOUT_MS,
      "setMetadata",
    );
    clients.set(voice, tts);
    return tts;
  })().finally(() => {
    clientReady.delete(voice);
  });

  clientReady.set(voice, work);
  return work;
}

async function resetClient(voice: string) {
  const current = clients.get(voice);
  clients.delete(voice);
  clientReady.delete(voice);
  if (current) {
    try {
      current.close();
    } catch {
      /* ignore */
    }
  }
}

/** Map client playback intent into Edge SSML rate (avoid HTMLAudio playbackRate stretch). */
function resolveEdgeRate(raw: string | null): string {
  const value = (raw || "").trim();
  if (!value) return "-8%";
  if (value === "slow") return "-30%";
  if (/^[+-]?\d+%$/.test(value)) return value;
  const num = Number(value);
  if (Number.isFinite(num) && num > 0 && num <= 1.5) {
    const pct = Math.round((num - 1) * 100);
    return `${pct > 0 ? "+" : ""}${pct}%`;
  }
  return "-8%";
}

function resolveVoiceKey(searchParams: URLSearchParams): VoiceKey | "KU" {
  const lang = (searchParams.get("lang") || "").toLowerCase().replace(/_/g, "-");
  const accent = (searchParams.get("accent") || "US").toUpperCase();
  if (lang.startsWith("ku") || accent === "KU") return "KU";
  if (lang.startsWith("tr") || accent === "TR") return "TR";
  if (lang.startsWith("de") || accent === "DE") return "DE";
  if (lang.startsWith("es") || accent === "ES") return "ES";
  if (lang.startsWith("fr") || accent === "FR") return "FR";
  if (lang.startsWith("en-gb") || lang.startsWith("en-uk") || accent === "UK") return "UK";
  return "US";
}

async function synthesizeOnce(text: string, voice: string, rate: string): Promise<Buffer> {
  const tts = await getClient(voice);
  const { audioStream } = tts.toStream(text, { rate, pitch: "default" });
  const audio = await withTimeout(streamToBuffer(audioStream), SYNTH_TIMEOUT_MS, "TTS");
  if (audio.length < MIN_AUDIO_BYTES) throw new Error("Empty/short audio");
  return audio;
}

async function synthesize(text: string, voice: string, rate: string): Promise<Buffer> {
  return enqueueVoice(voice, async () => {
    try {
      return await synthesizeOnce(text, voice, rate);
    } catch (first) {
      await resetClient(voice);
      try {
        return await synthesizeOnce(text, voice, rate);
      } catch {
        await resetClient(voice);
        throw first;
      }
    }
  });
}

/** Kurmanji Latin via kurdishtts.com (Edge has no ku voice). */
async function synthesizeKurmanji(
  text: string,
  rateRaw: string | null,
  speakerId: string,
): Promise<Buffer> {
  const apiKey = process.env.KURDISHTTS_TTS_KEY;
  if (!apiKey) throw new Error("KURDISHTTS_TTS_KEY is not configured.");

  let speed = 1;
  if (rateRaw === "slow") speed = 0.75;
  else if (rateRaw && Number.isFinite(Number(rateRaw)) && Number(rateRaw) > 0) {
    speed = Math.min(4, Math.max(0.25, Number(rateRaw)));
  }

  // mp3 ≈10× smaller than wav → faster download on mobile; HTMLAudio plays it natively.
  const response = await withTimeout(
    fetch(KU_TTS_URL, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        text: text.slice(0, 500),
        speaker_id: speakerId,
        dialect: "kurmanji",
        model_version: KU_MODEL,
        format: "mp3",
        speed,
      }),
    }),
    KU_SYNTH_TIMEOUT_MS,
    "kurdishtts",
  );

  if (response.status === 402 || response.status === 403) {
    throw new QuotaError();
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Kurdish TTS failed (${response.status})${detail ? `: ${detail.slice(0, 120)}` : ""}`);
  }
  const audio = Buffer.from(await response.arrayBuffer());
  if (audio.length < MIN_AUDIO_BYTES) throw new Error("Empty/short Kurdish audio");
  return audio;
}

function audioResponse(bytes: Buffer, contentType: string, cacheState: "hit" | "miss" | "shared") {
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(bytes.length),
      "Cache-Control": "public, max-age=2592000, immutable",
      "X-Speech-Cache": cacheState,
    },
  });
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const text = (searchParams.get("text") || "").trim().slice(0, 220);
    if (!text) return NextResponse.json({ error: "Missing text" }, { status: 400 });

    const voiceKey = resolveVoiceKey(searchParams);
    const rateParam = searchParams.get("rate");
    const rate = resolveEdgeRate(rateParam);
    const kuSpeaker = resolveKuSpeaker(searchParams.get("speaker"));
    const cacheKey =
      voiceKey === "KU"
        ? `KU|${kuSpeaker}|${rateParam || "default"}|${text}`
        : `${voiceKey}|48|${rate}|${text}`;
    const contentType = "audio/mpeg";

    const cached = audioCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return audioResponse(cached.bytes, cached.contentType, "hit");
    }

    const existing = pending.get(cacheKey);
    if (existing) {
      const shared = await existing;
      return audioResponse(shared.bytes, shared.contentType, "shared");
    }

    const work = (async () => {
      const bytes =
        voiceKey === "KU"
          ? await synthesizeKurmanji(text, rateParam, kuSpeaker)
          : await synthesize(text, VOICES[voiceKey], rate);
      const payload = { bytes, contentType };
      remember(cacheKey, bytes, contentType);
      return payload;
    })().finally(() => pending.delete(cacheKey));

    pending.set(cacheKey, work);
    const result = await work;
    return audioResponse(result.bytes, result.contentType, "miss");
  } catch (error) {
    if (error instanceof QuotaError || (error instanceof Error && error.message === "QUOTA_EXCEEDED")) {
      return NextResponse.json(
        { error: "QUOTA_EXCEEDED", code: "QUOTA_EXCEEDED" },
        { status: 402 },
      );
    }
    console.error("speech error", error);
    return NextResponse.json({ error: "Speech failed" }, { status: 500 });
  }
}
