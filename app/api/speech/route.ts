import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Edge neural voices — male preferred where available. No Kurdish voice in Edge. */
const VOICES = {
  US: "en-US-AndrewNeural",
  UK: "en-GB-RyanNeural",
  TR: "tr-TR-AhmetNeural",
  DE: "de-DE-ConradNeural",
  ES: "es-ES-AlvaroNeural",
  FR: "fr-FR-HenriNeural",
} as const;

type VoiceKey = keyof typeof VOICES;

const audioCache = new Map<string, { bytes: Buffer; at: number }>();
const pending = new Map<string, Promise<Buffer>>();
/** One in-flight Edge stream per voice — concurrent toStream corrupts audio (choppy/stutter). */
const voiceQueues = new Map<string, Promise<unknown>>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 6;
const MAX_ENTRIES = 80;
const SYNTH_TIMEOUT_MS = 10_000;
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

function remember(key: string, bytes: Buffer) {
  audioCache.set(key, { bytes, at: Date.now() });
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

function audioResponse(bytes: Buffer, cacheState: "hit" | "miss" | "shared") {
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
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
    if (voiceKey === "KU") {
      // Edge has no Kurmanji voice — client uses browser / alternate path.
      return NextResponse.json({ error: "Kurdish neural voice unavailable" }, { status: 404 });
    }

    const rate = resolveEdgeRate(searchParams.get("rate"));
    const voice = VOICES[voiceKey];
    const cacheKey = `${voiceKey}|48|${rate}|${text}`;
    const cached = audioCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return audioResponse(cached.bytes, "hit");
    }

    const existing = pending.get(cacheKey);
    if (existing) return audioResponse(await existing, "shared");

    const work = synthesize(text, voice, rate)
      .then((audio) => {
        remember(cacheKey, audio);
        return audio;
      })
      .finally(() => pending.delete(cacheKey));
    pending.set(cacheKey, work);
    return audioResponse(await work, "miss");
  } catch (error) {
    console.error("speech error", error);
    return NextResponse.json({ error: "Speech failed" }, { status: 500 });
  }
}
