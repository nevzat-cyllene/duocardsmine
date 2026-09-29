import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const VOICES = {
  US: "en-US-AndrewNeural",
  UK: "en-GB-RyanNeural",
} as const;

const audioCache = new Map<string, { bytes: Buffer; at: number }>();
const pending = new Map<string, Promise<Buffer>>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 6;
const MAX_ENTRIES = 80;
const SYNTH_TIMEOUT_MS = 8_000;

/** Keep one live Edge socket per voice — setMetadata alone is ~5s cold. */
const clients = new Map<string, MsEdgeTTS>();
const clientReady = new Map<string, Promise<MsEdgeTTS>>();

function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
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
    try { current.close(); } catch { /* ignore */ }
  }
}

async function synthesize(text: string, voice: string): Promise<Buffer> {
  try {
    const tts = await getClient(voice);
    const { audioStream } = tts.toStream(text, { rate: "-8%", pitch: "default" });
    const audio = await withTimeout(streamToBuffer(audioStream), SYNTH_TIMEOUT_MS, "TTS");
    if (!audio.length) throw new Error("Empty audio");
    return audio;
  } catch (error) {
    await resetClient(voice);
    throw error;
  }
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

    const accent = searchParams.get("accent") === "UK" ? "UK" : "US";
    const voice = VOICES[accent];
    const cacheKey = `${accent}|48|-8|${text}`;
    const cached = audioCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return audioResponse(cached.bytes, "hit");
    }

    const existing = pending.get(cacheKey);
    if (existing) return audioResponse(await existing, "shared");

    const work = synthesize(text, voice)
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
