import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Mature male neural voices via StreamElements (Amazon Polly under the hood). */
const VOICES = {
  US: "Matthew", // calm adult US male
  UK: "Brian", // classic mature UK male
} as const;

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const text = (searchParams.get("text") || "").trim().slice(0, 220);
    if (!text) return NextResponse.json({ error: "Missing text" }, { status: 400 });

    const accent = searchParams.get("accent") === "UK" ? "UK" : "US";
    const voice = VOICES[accent];
    const upstream = `https://api.streamelements.com/kappa/v2/speech?voice=${encodeURIComponent(voice)}&text=${encodeURIComponent(text)}`;
    const response = await fetch(upstream, {
      headers: { Accept: "audio/mpeg" },
      cache: "force-cache",
      next: { revalidate: 60 * 60 * 24 },
    });
    if (!response.ok) {
      return NextResponse.json({ error: "Speech upstream failed" }, { status: 502 });
    }

    const audio = await response.arrayBuffer();
    return new NextResponse(audio, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch (error) {
    console.error("speech error", error);
    return NextResponse.json({ error: "Speech failed" }, { status: 500 });
  }
}
