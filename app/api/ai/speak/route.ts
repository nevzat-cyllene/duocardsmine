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

    const result = await groqJson<SpeakPayload>(
      `You create DuoCards-style SPEAK conversation turns for English learners (B1–B2).
Return JSON with exactly:
- "prompt": one short natural spoken question in English (max 14 words).
- "promptTr": accurate Turkish translation of that same prompt question.
- "suggestions": exactly 2 objects { "en", "tr" }.
  - "en": a natural first-person answer the learner could say aloud (1 sentence, max 18 words).
  - "tr": accurate Turkish translation of that English answer.

CRITICAL — RECENT STUDY CARDS (highest priority):
- FOCUS WORDS below are from the learner's latest study cards. You MUST weave them in.
- The prompt question MUST naturally include at least ONE focus word/phrase (exact form or close inflection).
- EACH suggestion answer SHOULD use a focus word/phrase when meaning stays natural (prefer different focus words across the two suggestions).
- Never break meaning or force awkward English. If needed, gently steer the topic so a focus word fits.
- Prefer adapting the learner's example sentences into spoken replies when helpful.
- Do NOT quote dictionary labels, do NOT say "use this word", do NOT put words in asterisks/brackets.

Other rules:
- Sound spoken and human, not textbook.
- ${
        followUp
          ? "FOLLOW-UP turn: connect to the learner's last answer, then ask a related new question that still uses a focus word. Do not repeat earlier questions."
          : "OPENING turn: friendly everyday question built around a focus word."
      }
- Do not repeat the excludePrompt if provided.
- No meta commentary, no markdown.`,
      `Learner native language: ${nativeLanguage}
Exclude previous prompt (if any): ${excludePrompt || "(none)"}
Learner last answer: ${lastAnswer || "(none — open the chat)"}
Conversation so far:
${history || "(start)"}

FOCUS WORDS (must use this turn):
${focusLines}

Broader recent vocabulary (optional spice):
${cardLines}

Create the next SPEAK turn.`,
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
