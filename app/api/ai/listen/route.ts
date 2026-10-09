import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";

export const runtime = "nodejs";

type ListenSuggestion = { en: string; tr: string };
type ListenPayload = {
  prompt: string;
  promptTr: string;
  suggestions: ListenSuggestion[];
};

function normalizePayload(raw: unknown): ListenPayload | null {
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
    .filter((item): item is ListenSuggestion => Boolean(item))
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
      focusCards?: Array<{
        target?: string;
        translation?: string | null;
        example?: string | null;
        example_translation?: string | null;
      }>;
      nativeLanguage?: string;
      excludePrompt?: string;
      lastAnswer?: string;
      history?: Array<{ role?: string; content?: string }>;
    };

    const nativeLanguage = body.nativeLanguage || "tr";
    const excludePrompt = (body.excludePrompt || "").trim().slice(0, 200);
    const lastAnswer = (body.lastAnswer || "").trim().slice(0, 400);
    const history = (body.history || [])
      .slice(-12)
      .map((item) => `${item.role || "user"}: ${(item.content || "").slice(0, 300)}`)
      .join("\n");

    const normalizeCard = (card: {
      target?: string;
      translation?: string | null;
      example?: string | null;
      example_translation?: string | null;
    }) => ({
      target: (card.target || "").trim(),
      translation: (card.translation || "").trim(),
      example: (card.example || "").trim(),
      example_translation: (card.example_translation || "").trim(),
    });

    const cards = (body.cards || []).slice(0, 16).map(normalizeCard).filter((c) => c.target);
    const focusCards = (body.focusCards || [])
      .slice(0, 4)
      .map(normalizeCard)
      .filter((c) => c.target);
    const focus = focusCards.length ? focusCards : cards.slice(0, 3);

    if (!cards.length) {
      return NextResponse.json({ error: "Kart gerekli." }, { status: 400 });
    }

    const formatCard = (card: (typeof cards)[number]) =>
      `- ${card.target}${card.translation ? ` = ${card.translation}` : ""}${
        card.example ? ` | ex: ${card.example}` : ""
      }`;

    const focusLines = focus.map(formatCard).join("\n");
    const cardLines = cards.map(formatCard).join("\n");
    const followUp = Boolean(lastAnswer || history);

    const result = await groqJson<ListenPayload>(
      `You create DuoCards-style LISTEN / comprehension chat turns for English learners (B1–B2).
The learner must LISTEN first (text is also shown). You speak short natural English they can hear aloud.

Return JSON with exactly:
- "prompt": 1–2 short spoken sentences OR one clear spoken question (max ~22 words total). Easy to hear.
- "promptTr": accurate Turkish translation of that prompt.
- "suggestions": exactly 2 objects { "en", "tr" } — natural spoken replies the learner could say after listening.
  - Keep each suggestion to 1 short sentence (max 16 words).

CRITICAL — RECENT STUDY CARDS:
- FOCUS WORDS are from the learner's latest study cards. You MUST weave them in naturally.
- The prompt MUST include at least ONE focus word/phrase (exact or light inflection).
- Suggestions should also reuse focus words when meaning stays natural.
- Prefer adapting the learner's example sentences into clear spoken lines.
- Never break meaning, never force awkward English; gently steer the topic so a focus word fits.
- No dictionary labels, asterisks, or "use this word" meta talk.

Other rules:
- ${
        followUp
          ? "FOLLOW-UP: briefly acknowledge their last reply (optional short clause), then give a NEW listening line/question with a focus word. Do not repeat earlier prompts."
          : "OPENING: friendly listening starter built around a focus word."
      }
- Do not repeat the excludePrompt.
- No markdown.`,
      `Learner native language: ${nativeLanguage}
Exclude previous prompt (if any): ${excludePrompt || "(none)"}
Learner last answer: ${lastAnswer || "(none — open the chat)"}
Conversation so far:
${history || "(start)"}

FOCUS WORDS (must use this turn):
${focusLines}

Broader recent vocabulary:
${cardLines}

Create the next LISTEN turn.`,
      { temperature: 0.65, timeoutMs: 35000, maxAttempts: 3 },
    );

    const payload = normalizePayload(result);
    if (!payload) {
      return NextResponse.json({ error: "AI boş yanıt döndü." }, { status: 502 });
    }
    return NextResponse.json(payload);
  } catch (error) {
    console.error("listen ai error", error);
    return NextResponse.json(
      { error: "LISTEN turu üretilemedi. Birkaç saniye sonra tekrar dene." },
      { status: 502 },
    );
  }
}
