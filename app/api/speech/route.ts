import { Readable } from "stream";
import { NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Mature charismatic General American / British neural voices. */
const VOICES = {
  US: "en-US-AndrewNeural",
  UK: "en-GB-RyanNeural",
} as const;

const audioCache = new Map<string, { bytes: Buffer; at: number }>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 6;
const MAX_ENTRIES = 80;

type WarmVoice = { voice: string; tts: MsEdgeTTS; at: number };
let warm: WarmVoice | null = null;

function remember(key: string, bytes: Buffer) {
  if (!bytes.length) return;
  audioCache.set(key, { bytes, at: Date.now() });
  while (audioCache.size > MAX_ENTRIES) {
    const first = audioCache.keys().next().value;
    if (!first) break;
    audioCache.delete(first);
  }
}

async function readyTts(voice: string) {
  if (warm && warm.voice === voice && Date.now() - warm.at < 90_000) {
    warm.at = Date.now();
    return warm.tts;
  }
  try { warm?.tts.close(); } catch { /* ignore */ }
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  warm = { voice, tts, at: Date.now() };
  return tts;
}

function nodeToWeb(stream: Readable, onComplete: (bytes: Buffer) => void, onFail: () => void) {
  const chunks: Buffer[] = [];
  return new ReadableStream<Uint8Array>({
    start(controller) {
      stream.on("data", (chunk) => {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        chunks.push(buf);
        controller.enqueue(new Uint8Array(buf));
      });
      stream.on("end", () => {
        onComplete(Buffer.concat(chunks));
        controller.close();
      });
      stream.on("error", (error) => {
        onFail();
        controller.error(error);
      });
    },
    cancel() {
      onFail();
      stream.destroy();
    },
  });
}

function cachedResponse(bytes: Buffer) {
  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(bytes.length),
      "Cache-Control": "public, max-age=2592000, immutable",
      "X-Speech-Cache": "hit",
    },
  });
}

export async function GET(request: Request) {
  let usedWarm = true;
  try {
    const requestUrl = new URL(request.url);
    const text = (requestUrl.searchParams.get("text") || "").trim().slice(0, 220);
    if (!text) return NextResponse.json({ error: "Missing text" }, { status: 400 });

    const accent = requestUrl.searchParams.get("accent") === "UK" ? "UK" : "US";
    const voice = VOICES[accent];
    const cacheKey = `${accent}|${text}`;
    const cached = audioCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return cachedResponse(cached.bytes);
    }

    let tts: MsEdgeTTS;
    try {
      tts = await readyTts(voice);
    } catch {
      usedWarm = false;
      try { warm?.tts.close(); } catch { /* ignore */ }
      warm = null;
      tts = await readyTts(voice);
    }

    const { audioStream } = tts.toStream(text, {
      rate: "default",
      pitch: "default",
    });

    const webStream = nodeToWeb(
      audioStream,
      (bytes) => remember(cacheKey, bytes),
      () => {
        if (!usedWarm) return;
        try { warm?.tts.close(); } catch { /* ignore */ }
        warm = null;
      },
    );

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=2592000, immutable",
        "X-Speech-Cache": "miss",
      },
    });
  } catch (error) {
    console.error("speech error", error);
    try { warm?.tts.close(); } catch { /* ignore */ }
    warm = null;
    return NextResponse.json({ error: "Speech failed" }, { status: 500 });
  }
}
