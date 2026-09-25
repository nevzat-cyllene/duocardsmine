import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Charismatic General American male / British male (Edge neural). */
const VOICES = {
  US: "en-US-AndrewNeural",
  UK: "en-GB-RyanNeural",
} as const;

function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
}

export async function GET(request: Request) {
  let tts: MsEdgeTTS | null = null;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const text = (searchParams.get("text") || "").trim().slice(0, 220);
    if (!text) return NextResponse.json({ error: "Missing text" }, { status: 400 });

    const accent = searchParams.get("accent") === "UK" ? "UK" : "US";
    const voice = VOICES[accent];

    tts = new MsEdgeTTS();
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, {
      rate: "default",
      pitch: "default",
    });

    const audio = await Promise.race([
      streamToBuffer(audioStream),
      new Promise<Buffer>((_, reject) => {
        setTimeout(() => reject(new Error("TTS timeout")), 20_000);
      }),
    ]);
    try { tts.close(); } catch { /* ignore */ }
    tts = null;

    if (!audio.length) {
      return NextResponse.json({ error: "Empty audio" }, { status: 502 });
    }

    return new NextResponse(new Uint8Array(audio), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("speech error", error);
    try { tts?.close(); } catch { /* ignore */ }
    return NextResponse.json({ error: "Speech failed" }, { status: 500 });
  }
}
