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
      /** @deprecated prefer primaryFocus — kept for older clients */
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

    const result = await groqJson<SpeakPayload>(
      `You create DuoCards-style SPEAK conversation turns for English learners (B1–B2).
Return JSON with exactly:
- "prompt": what the tutor says aloud in English.
- "promptTr": accurate Turkish translation of that same prompt.
- "suggestions": exactly 2 objects { "en", "tr" }.
  - "en": a natural first-person answer the learner could say aloud (1 sentence, max 18 words).
  - "tr": accurate Turkish translation of that English answer.

VOCABULARY RULES (strict — quality over forcing words):
- This turn has ONE primary focus phrase only (see PRIMARY FOCUS below).
- Prefer adapting the learner's own example sentence if provided — rephrase into a spoken question.
- Use the focus phrase ONLY when it fits native, grammatical English.
- NEVER invent awkward collocations just to include the phrase (e.g. do NOT force "lay down" into food/recipe contexts if that is not how the phrase is used).
- If a natural content question would sound weird, ask a clean usage question instead, e.g.:
  - "When would you say \\"lay down\\"?"
  - "Can you use \\"lay down\\" in a short sentence?"
- At most ONE vocabulary focus in the prompt. Do not pack multiple study words into one sentence.
- Suggestion 1 may reuse the focus phrase if natural; suggestion 2 can be a natural reply without it.
- Do NOT quote dictionary labels, do NOT say "use this word", no asterisks/brackets.

${
  followUp
    ? `FOLLOW-UP turn (learner already answered):
- "prompt" = 1–2 short spoken sentences (max ~28 words):
  1) Briefly react to their last answer.
  2) Ask a NEW practice question built around the PRIMARY FOCUS (or a clean usage question).
- OFF-TOPIC: acknowledge briefly, redirect to language practice, then ask the focus question.
- Do not repeat excludePrompt / earlier questions.
- If this is a REVISIT of a word they saw earlier, use a DIFFERENT context/frame than before.`
    : `OPENING turn:
- "prompt": one short natural spoken question (max 16 words) around the PRIMARY FOCUS, or a clean usage question.
- No acknowledgment yet.`
}

Other rules:
- Sound spoken and human, not textbook.
- No meta commentary, no markdown.`,
      `Learner native language: ${nativeLanguage}
Exclude previous prompt (if any): ${excludePrompt || "(none)"}
Learner last answer: ${lastAnswer || "(none — open the chat)"}
Conversation so far:
${history || "(start)"}

PRIMARY FOCUS (only this phrase for the question):
${formatCard(primary)}
Preferred example frame (adapt if natural; otherwise ask a usage question):
${primary.example || "(none — use a clean usage question)"}
Meaning hint: ${primary.translation || "(none)"}

Broader recent vocabulary (optional topic spice ONLY — do NOT force into the sentence):
${broader || "(none)"}

Create the next SPEAK turn.`,
      { temperature: 0.55, timeoutMs: 35000, maxAttempts: 3 },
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
