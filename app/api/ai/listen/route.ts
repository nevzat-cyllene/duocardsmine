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

type CardIn = {
  target?: string;
  translation?: string | null;
  example?: string | null;
  example_translation?: string | null;
};

function normalizeCard(card: CardIn) {
  return {
    target: (card.target || "").trim(),
    translation: (card.translation || "").trim(),
    example: (card.example || "").trim(),
    example_translation: (card.example_translation || "").trim(),
  };
}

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

function formatCard(card: ReturnType<typeof normalizeCard>) {
  return `- ${card.target}${card.translation ? ` = ${card.translation}` : ""}${
    card.example ? ` | ex: ${card.example}` : ""
  }`;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });

    const body = (await request.json()) as {
      cards?: CardIn[];
      primaryFocus?: CardIn | null;
      focusCards?: CardIn[];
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

    const cards = (body.cards || []).slice(0, 16).map(normalizeCard).filter((c) => c.target);
    const primaryRaw =
      body.primaryFocus ||
      (Array.isArray(body.focusCards) && body.focusCards[0] ? body.focusCards[0] : null);
    const primary = primaryRaw ? normalizeCard(primaryRaw) : cards[0] || null;

    if (!cards.length || !primary?.target) {
      return NextResponse.json({ error: "Kart gerekli." }, { status: 400 });
    }

    const followUp = Boolean(lastAnswer || history);
    const broader = cards
      .filter((c) => c.target !== primary.target)
      .slice(0, 8)
      .map(formatCard)
      .join("\n");

    const result = await groqJson<ListenPayload>(
      `You create DuoCards-style LISTEN / comprehension chat turns for English learners (B1–B2).
The learner must LISTEN first (text is also shown). You speak short natural English they can hear aloud.

Return JSON with exactly:
- "prompt": 1–2 short spoken sentences OR one clear spoken question (max ~22 words total). Easy to hear.
- "promptTr": accurate Turkish translation of that prompt.
- "suggestions": exactly 2 objects { "en", "tr" } — natural spoken replies after listening.
  - Keep each suggestion to 1 short sentence (max 16 words).

VOCABULARY RULES (strict — quality over forcing words):
- This turn has ONE primary focus phrase only (see PRIMARY FOCUS below).
- Prefer the learner's own example as the listening line when it is natural spoken English.
- Use the focus phrase ONLY when it fits native, grammatical English.
- NEVER invent awkward collocations just to include the phrase.
- If a natural content line would sound weird, use a clean usage prompt, e.g. listen to: "When would you say \\"lay down\\"?"
- At most ONE vocabulary focus in the prompt.
- Suggestion 1 may reuse the focus phrase if natural; suggestion 2 can omit it.
- No dictionary labels, asterisks, or "use this word" meta talk.

Other rules:
- ${
        followUp
          ? "FOLLOW-UP: briefly acknowledge their last reply (optional), then a NEW listening line/question with the PRIMARY FOCUS in a DIFFERENT natural frame. Do not repeat earlier prompts."
          : "OPENING: friendly listening starter around the PRIMARY FOCUS (or clean usage line)."
      }
- Do not repeat the excludePrompt.
- No markdown.`,
      `Learner native language: ${nativeLanguage}
Exclude previous prompt (if any): ${excludePrompt || "(none)"}
Learner last answer: ${lastAnswer || "(none — open the chat)"}
Conversation so far:
${history || "(start)"}

PRIMARY FOCUS (only this phrase for the listening line):
${formatCard(primary)}
Preferred example frame (prefer as listening text if natural):
${primary.example || "(none — use a clean usage listening line)"}
Meaning hint: ${primary.translation || "(none)"}

Broader recent vocabulary (optional spice ONLY — do NOT force into the sentence):
${broader || "(none)"}

Create the next LISTEN turn.`,
      { temperature: 0.55, timeoutMs: 35000, maxAttempts: 3 },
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
