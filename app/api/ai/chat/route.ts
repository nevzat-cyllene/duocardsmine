import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";

export const runtime = "nodejs";

type ChatIntent = "synonyms" | "meaning" | "examples" | "origin" | "teach" | "free";

type CardContext = {
  target: string;
  translation: string | null;
  definition: string | null;
  example: string | null;
  example_translation: string | null;
  part_of_speech: string | null;
  phonetic: string | null;
  synonyms: string[] | null;
  collocations: string[] | null;
  usage_note: string | null;
  study_language?: string | null;
};

const INTENT_TASK: Record<ChatIntent, string> = {
  synonyms:
    "List 3–5 natural synonyms/near-synonyms for the headword. For each, give a one-line nuance note. If the study language is not English, keep synonyms in the study language.",
  meaning:
    "Explain the headword's meaning clearly for a language learner: core sense, when it is used, and one short paraphrase. Add a brief Turkish gloss if the learner native side is Turkish-friendly.",
  examples:
    "Write exactly 3 short, natural example sentences that use the headword correctly. Output ONLY those 3 sentences in the study language — numbered 1–3, one sentence per line. No translations, no bilingual pairs, no extra commentary.",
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

function asStringList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const list = value.map(String).map((s) => s.trim()).filter(Boolean);
  return list.length ? list : null;
}

function snapshotCard(raw: unknown): CardContext | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const target = String(obj.target || "").trim();
  if (!target) return null;
  return {
    target,
    translation: obj.translation != null ? String(obj.translation) : null,
    definition: obj.definition != null ? String(obj.definition) : null,
    example: obj.example != null ? String(obj.example) : null,
    example_translation: obj.example_translation != null ? String(obj.example_translation) : null,
    part_of_speech: obj.part_of_speech != null ? String(obj.part_of_speech) : null,
    phonetic: obj.phonetic != null ? String(obj.phonetic) : null,
    synonyms: asStringList(obj.synonyms),
    collocations: asStringList(obj.collocations),
    usage_note: obj.usage_note != null ? String(obj.usage_note) : null,
    study_language: obj.study_language != null ? String(obj.study_language) : null,
  };
}

function fallbackReply(intent: ChatIntent, card: CardContext) {
  const head = card.target.trim() || "this word";
  const gloss = (card.translation || "").trim();
  const def = (card.definition || "").trim();
  const syns = (card.synonyms || []).slice(0, 5);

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
      return `1. She noticed the ${head} right away.\n2. They talked about the ${head} at lunch.\n3. I wrote a note using ${head}.`;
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

const CARD_SELECT =
  "target,translation,definition,example,example_translation,part_of_speech,phonetic,synonyms,collocations,usage_note";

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
      card?: unknown;
    };
    const cardId = body.cardId?.trim();
    const message = body.message?.trim().slice(0, 600);
    const intent = normalizeIntent(body.intent);
    const clientStudy = String(body.targetLanguage || "").trim().toLowerCase();
    if (!message) {
      return NextResponse.json({ error: "Kart ve soru gerekli." }, { status: 400 });
    }

    let card: CardContext | null = null;

    if (cardId) {
      // Avoid study_language in SELECT — missing column / schema-cache errors used to
      // surface as a false "Kart bulunamadı" on every chip tap.
      const { data, error } = await supabase
        .from("cards")
        .select(CARD_SELECT)
        .eq("id", cardId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (!error && data) {
        card = {
          target: String(data.target || ""),
          translation: data.translation ?? null,
          definition: data.definition ?? null,
          example: data.example ?? null,
          example_translation: data.example_translation ?? null,
          part_of_speech: data.part_of_speech ?? null,
          phonetic: data.phonetic ?? null,
          synonyms: asStringList(data.synonyms),
          collocations: asStringList(data.collocations),
          usage_note: data.usage_note ?? null,
        };
      } else if (error) {
        console.error("card tutor lookup", error.message);
      }
    }

    // Overlay already has the learn card — never fail the chat for a transient DB miss.
    if (!card?.target) {
      card = snapshotCard(body.card);
    }
    if (!card?.target) {
      return NextResponse.json({ error: "Kart bulunamadı." }, { status: 404 });
    }

    const studyLanguage =
      String(card.study_language || clientStudy || "en").toLowerCase() || "en";
    const task = INTENT_TASK[intent];

    // groqJson coerces { reply } → { answer }; read both.
    const result = await groqJson<{ reply?: string; answer?: string }>(
      [
        "You are a warm, precise language tutor in a DuoCards-style INFO chat.",
        "Answer the learner's request DIRECTLY with useful content — never stall with vague invitations like \"let's examine this together\".",
        `Study language of the headword: ${studyLanguage}.`,
        intent === "examples"
          ? `For examples: reply ONLY in ${studyLanguage}. Exactly 3 numbered lines. No translations, no Turkish, no bilingual text, no headers.`
          : "Prefer clear English explanations; add short Turkish help only when it truly helps. Keep replies compact.",
        "Use the card fields when present. If fields are sparse, still help using target + translation — do not invent fake dictionary citations or etymology.",
        "Keep replies short and tidy (examples: 3 lines; other intents: about 2–5 short sentences). Return JSON with exactly one key: reply.",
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
