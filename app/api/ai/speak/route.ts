import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";

export const runtime = "nodejs";

type SpeakSuggestion = { en: string; tr: string };
type SpeakPayload = {
  prompt: string;
  promptTr: string;
  suggestions: SpeakSuggestion[];
};

function normalizePayload(raw: unknown): SpeakPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const prompt = typeof obj.prompt === "string" ? obj.prompt.trim() : "";
  const promptTr =
    (typeof obj.promptTr === "string" && obj.promptTr.trim()) ||
    (typeof obj.prompt_tr === "string" && obj.prompt_tr.trim()) ||
    "";
  const suggestionsRaw = Array.isArray(obj.suggestions) ? obj.suggestions : [];
  const suggestions = suggestionsRaw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const en = typeof row.en === "string" ? row.en.trim() : "";
      const tr = typeof row.tr === "string" ? row.tr.trim() : "";
      if (!en) return null;
      return { en, tr: tr || en };
    })
    .filter((item): item is SpeakSuggestion => Boolean(item))
    .slice(0, 2);
  if (!prompt || suggestions.length < 2) return null;
  return { prompt, promptTr: promptTr || prompt, suggestions };
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });

    const body = (await request.json()) as {
      cards?: Array<{
        target?: string;
        translation?: string | null;
        example?: string | null;
        example_translation?: string | null;
      }>;
      nativeLanguage?: string;
      excludePrompt?: string;
    };

    const nativeLanguage = body.nativeLanguage || "tr";
    const excludePrompt = (body.excludePrompt || "").trim().slice(0, 200);
    const cards = (body.cards || [])
      .slice(0, 12)
      .map((card) => ({
        target: (card.target || "").trim(),
        translation: (card.translation || "").trim(),
        example: (card.example || "").trim(),
        example_translation: (card.example_translation || "").trim(),
      }))
      .filter((card) => card.target);

    if (!cards.length) {
      return NextResponse.json({ error: "Kart gerekli." }, { status: 400 });
    }

    const cardLines = cards
      .map(
        (card) =>
          `- ${card.target}${card.translation ? ` = ${card.translation}` : ""}${
            card.example ? ` | ex: ${card.example}` : ""
          }`,
      )
      .join("\n");

    const result = await groqJson<SpeakPayload>(
      `You create DuoCards-style SPEAK practice turns for English learners (B1–B2).
Return JSON with exactly:
- "prompt": one short natural spoken question in English (max 12 words), everyday conversation.
- "promptTr": accurate Turkish translation of that same prompt question.
- "suggestions": exactly 2 objects { "en", "tr" }.
  - "en": a natural first-person answer the learner could say aloud (1 sentence, max 18 words).
  - "tr": accurate Turkish translation of that English answer.
Rules:
- Prefer weaving in the learner's vocabulary cards when it fits naturally.
- Answers must sound spoken, not textbook.
- Do not repeat the excludePrompt if provided.
- No meta commentary, no markdown.`,
      `Learner native language: ${nativeLanguage}
Exclude previous prompt (if any): ${excludePrompt || "(none)"}

Vocabulary cards:
${cardLines}

Create one fresh SPEAK turn.`,
      { temperature: 0.65, timeoutMs: 35000, maxAttempts: 3 },
    );

    const payload = normalizePayload(result);
    if (!payload) {
      return NextResponse.json({ error: "AI boş yanıt döndü." }, { status: 502 });
    }
    return NextResponse.json(payload);
  } catch (error) {
    console.error("speak ai error", error);
    return NextResponse.json(
      { error: "SPEAK sorusu üretilemedi. Birkaç saniye sonra tekrar dene." },
      { status: 502 },
    );
  }
}
