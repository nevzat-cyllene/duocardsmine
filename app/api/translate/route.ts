import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { APP_LANGUAGE_LABELS } from "@/lib/language-labels";
import { translateText } from "@/lib/ai/translation";
import { MAX_TRANSLATION_LENGTH } from "@/lib/translation-contract";

export const runtime = "nodejs";
export const maxDuration = 60;

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  let body;
  try { body = await request.json(); } catch { return json({ code: "INVALID_REQUEST" }, 400); }
  if (!body || typeof body !== "object" || typeof body.text !== "string") return json({ code: "INVALID_REQUEST" }, 400);
  const text = body.text.trim();
  if (text.length > MAX_TRANSLATION_LENGTH) return json({ code: "TEXT_TOO_LONG", maxLength: MAX_TRANSLATION_LENGTH }, 400);
  const from = body.from ?? "en";
  const to = body.to ?? "tr";
  if (typeof from !== "string" || typeof to !== "string"
    || !Object.hasOwn(APP_LANGUAGE_LABELS, from) || !Object.hasOwn(APP_LANGUAGE_LABELS, to)) {
    return json({ code: "INVALID_LANGUAGE" }, 400);
  }
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return json({ code: "UNAUTHORIZED" }, 401);
    if (!text) return json({ translation: "", target: "", inputLanguage: from, alternativeAvailable: false });
    const previousTranslations = Array.isArray(body.previousTranslations)
      ? body.previousTranslations.filter((value: unknown): value is string => typeof value === "string" && value.length <= MAX_TRANSLATION_LENGTH * 4).slice(-8)
      : [];
    const result = await translateText({ text, from, to, card: body.card === true, alternative: body.alternative === true, previousTranslations }, request.signal);
    return json({ ...result, via: "groq" });
  } catch (error) {
    console.error("translate error", error instanceof Error ? error.message : "Unknown error");
    return json({ code: "TRANSLATION_UNAVAILABLE", error: "Translation could not be completed. Please retry." }, 503);
  }
}
