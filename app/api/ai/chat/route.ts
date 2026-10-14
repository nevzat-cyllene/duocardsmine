import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";

export const runtime = "nodejs";

type ChatIntent = "synonyms" | "meaning" | "examples" | "origin" | "teach" | "free";

const INTENT_TASK: Record<ChatIntent, string> = {
  synonyms:
    "List 3–5 natural synonyms/near-synonyms for the headword. For each, give a one-line nuance note. If the study language is not English, keep synonyms in the study language.",
  meaning:
    "Explain the headword's meaning clearly for a language learner: core sense, when it is used, and one short paraphrase. Add a brief Turkish gloss if the learner native side is Turkish-friendly.",
  examples:
    "Write exactly 3 natural example sentences that use the headword correctly. Put each study-language sentence on its own line, then a short translation on the next line.",
  origin:
    "Briefly explain etymology / word origin if reasonably known. If unsure, say so and give related word-family or morphology notes instead — never invent a fake etymology.",
  teach:
    "Teach one useful, memorable insight about this headword (collocation, register, common mistake, or mini tip). Keep it concrete and practical.",
  free:
    "Answer the learner's question directly and helpfully about this card only.",
};

function normalizeIntent(value: unknown): ChatIntent {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "synonyms" || raw === "meaning" || raw === "examples" || raw === "origin" || raw === "teach") {
    return raw;
  }
  return "free";
}

function fallbackReply(
  intent: ChatIntent,
  card: { target?: string | null; translation?: string | null; definition?: string | null; synonyms?: unknown },
) {
  const head = String(card.target || "").trim() || "this word";
  const gloss = String(card.translation || "").trim();
  const def = String(card.definition || "").trim();
  const syns = Array.isArray(card.synonyms)
    ? card.synonyms.map(String).filter(Boolean).slice(0, 5)
    : [];

  switch (intent) {
    case "synonyms":
      if (syns.length) {
        return `Near synonyms for "${head}": ${syns.join(", ")}.${gloss ? ` Learner gloss: ${gloss}.` : ""}`;
      }
      return gloss
        ? `"${head}" is close in sense to ideas around "${gloss}". Try comparing it with near-synonyms in a dictionary for nuance.`
        : `For "${head}", compare near-synonyms in a trusted dictionary — nuance depends on context.`;
    case "meaning":
      if (def) return def;
      return gloss
        ? `"${head}" means roughly "${gloss}". Use it when that sense fits the situation.`
        : `"${head}" is the headword on this card — open the dictionary panel for a fuller definition.`;
    case "examples":
      return gloss
        ? `1. I need to deal with ${head}.\n   (${gloss} ile ilgili bir durum)\n2. Can you explain ${head} simply?\n3. We practiced ${head} today.`
        : `1. Let's look at how "${head}" works in a sentence.\n2. I heard someone use "${head}" yesterday.\n3. Try writing your own sentence with "${head}".`;
    case "origin":
      return `I don't have a verified etymology for "${head}" here. Check a trusted etymology source, or ask about related forms / word family instead.`;
    case "teach":
      return gloss
        ? `Tip: lock "${head}" to the sense "${gloss}" and notice which verbs/nouns sit next to it in real sentences — collocations beat isolated memorizing.`
        : `Tip: learn "${head}" with one strong example sentence you can reuse, then swap only one word at a time.`;
    default:
      return gloss
        ? `"${head}" ≈ ${gloss}. Ask for synonyms, meaning, examples, or origin for a deeper dive.`
        : `Ask me about the meaning, synonyms, examples, or origin of "${head}".`;
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });

    const body = (await request.json()) as {
      cardId?: string;
      message?: string;
      intent?: string;
      targetLanguage?: string;
    };
    const cardId = body.cardId?.trim();
    const message = body.message?.trim().slice(0, 600);
    const intent = normalizeIntent(body.intent);
    const clientStudy = String(body.targetLanguage || "").trim().toLowerCase();
    if (!cardId || !message) {
      return NextResponse.json({ error: "Kart ve soru gerekli." }, { status: 400 });
    }

    const { data: card, error } = await supabase
      .from("cards")
      .select(
        "target,translation,definition,example,example_translation,part_of_speech,phonetic,synonyms,collocations,usage_note,study_language",
      )
      .eq("id", cardId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (error || !card) return NextResponse.json({ error: "Kart bulunamadı." }, { status: 404 });

    const studyLanguage = String(card.study_language || clientStudy || "en").toLowerCase() || "en";
    const task = INTENT_TASK[intent];

    // groqJson coerces { reply } → { answer }; read both.
    const result = await groqJson<{ reply?: string; answer?: string }>(
      [
        "You are a warm, precise language tutor in a DuoCards-style INFO chat.",
        "Answer the learner's request DIRECTLY with useful content — never stall with vague invitations like \"let's examine this together\".",
        `Study language of the headword: ${studyLanguage}. Keep example headwords and synonyms in that language.`,
        "Prefer clear English explanations; add short Turkish help when it helps a Turkish learner.",
        "Use the card fields when present. If fields are sparse, still help using target + translation — do not invent fake dictionary citations or etymology.",
        "Keep replies concrete (about 3–8 short sentences or a tight numbered list). Return JSON with exactly one key: reply.",
      ].join(" "),
      [
        `Task (${intent}): ${task}`,
        `Card:\n${JSON.stringify(card)}`,
        `Learner question:\n${message}`,
      ].join("\n\n"),
      { temperature: 0.4, timeoutMs: 35_000 },
    );

    const text = String(result.reply || result.answer || "").trim();
    return NextResponse.json({
      reply: text || fallbackReply(intent, card),
    });
  } catch (caught) {
    console.error("card tutor error", caught);
    return NextResponse.json({ error: "AI yanıt veremedi." }, { status: 502 });
  }
}
