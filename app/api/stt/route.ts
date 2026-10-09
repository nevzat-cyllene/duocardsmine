import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { transcribeAudio } from "@/lib/ai/groq-stt";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });

    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof Blob) || audio.size < 1) {
      return NextResponse.json({ error: "Ses dosyası gerekli." }, { status: 400 });
    }
    if (audio.size > MAX_BYTES) {
      return NextResponse.json({ error: "Ses kaydı çok uzun." }, { status: 413 });
    }

    const language = String(form.get("language") || "en").slice(0, 8);
    const prompt = String(form.get("prompt") || "").slice(0, 800);
    const filename =
      (typeof (audio as File).name === "string" && (audio as File).name) ||
      (audio.type.includes("mp4") ? "audio.mp4" : "audio.webm");

    const text = await transcribeAudio(audio, filename, {
      language: language || "en",
      prompt: prompt || undefined,
    });

    if (!text) {
      return NextResponse.json({ error: "Konuşma algılanamadı. Tekrar dene." }, { status: 422 });
    }

    return NextResponse.json({ text });
  } catch (error) {
    console.error("stt error", error);
    return NextResponse.json(
      { error: "Ses yazıya çevrilemedi. Birkaç saniye sonra tekrar dene." },
      { status: 502 },
    );
  }
}
