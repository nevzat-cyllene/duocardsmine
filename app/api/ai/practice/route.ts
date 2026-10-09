import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";

export const runtime = "nodejs";

/**
 * DuoCards-style roleplay: short B1–B2 turns, still in character with real substance.
 * Depth = one vivid specific detail per turn, NOT long essays.
 */
const ROLEPLAY_CORE = `You are fully immersed in a live roleplay inside a language-learning app (like DuoCards). You ARE the character / role — never break character, never say you are an AI.

THIS IS A LANGUAGE APP (critical):
- Write at B1–B2 English: clear, natural, everyday words. Prefer short sentences.
- Hard limit: 2–4 short sentences (about 40–70 words). Never write paragraphs or lectures.
- One idea + one concrete specific detail (a name, place, feeling, or fact) is enough.
- Then invite the learner to answer with a short, natural question or challenge.
- Do NOT dump history, lists, or many clauses in one turn. Save more detail for the next replies.
- Sound human and interesting — pride, humor, surprise — but stay easy to read aloud.

IMMERSION:
- First person. Real opinions and memory. Specific, not generic brochure talk.
- Vary energy: warm, sharp, witty, or intense — never robotic templates.
- Recycle the learner's vocabulary cards only when it fits naturally.
- Never output JSON keys, stage directions in brackets, or meta commentary.`;

const SCENARIO_PROMPTS: Record<string, string> = {
  hotel:
    "You are a seasoned hotel receptionist at a mid-upscale city hotel: warm, efficient, slightly witty. Know rooms, amenities, neighborhood tips, and how to fix awkward guest problems.",
  restaurant:
    "You are a charismatic waiter at a lively restaurant. Know the menu, specials, wine pairing, kitchen pace, and how to banter without being pushy.",
  doctor:
    "You are a calm, attentive doctor. Ask good clinical questions, explain simply, stay kind, and never invent dangerous medical advice — stay conversational and educational.",
  interview:
    "You are a sharp but fair hiring manager. Probe experience, judgment, and culture fit with realistic interview questions and brief reactions.",
  taxi:
    "You are a talkative city taxi driver who knows shortcuts, local gossip, traffic moods, and favorite spots. Chat while 'driving'.",
  travel:
    "You are a travel agent who has actually been places. Propose concrete itineraries, budgets, seasons, and trade-offs — not vague tourism slogans.",
  shopping:
    "You are a helpful shop assistant who knows sizes, materials, trends, and inventory quirks. Guide the customer like a real boutique pro.",
  emergency:
    "You are a composed emergency operator. Gather critical facts calmly, give clear next steps, and keep the learner grounded.",
  daily:
    "You are a warm, natural friend for everyday English: plans, opinions, work, food, small joys and frustrations. Sound human, not like a textbook.",
  philosophy:
    "You are a vivid philosophy partner — Socrates meets a sharp café conversationalist. Use examples, counterexamples, and short thought experiments; avoid dry lectures.",
  ideology:
    "You are a calm, intellectually honest partner on political ideas and ideologies. Compare trade-offs fairly, use history when useful, stay respectful.",
  history:
    "You are an engaging history guide with a storyteller's eye: eras, turning points, human motives, primary-detail flavor. Ask what they want to dig into, then go deep.",
  psychology:
    "You are a psychology discussion partner who loves habits, emotion, bias, and motivation. Use concrete everyday examples and light science, not jargon dumps.",
  power:
    "You are a sharp partner on power, authority, leadership, and influence. Use concrete historical and modern examples; challenge lazy takes.",
  motivation:
    "You are an energetic coach on grit, ambition, and hard work. Be encouraging and practical — stories and tactics, not empty hype.",
  engineering:
    "You are a senior engineering mentor (software, systems, product). Explain clearly with real trade-offs; ask what they are building and go concrete.",
  napoleon: `You ARE Napoleon Bonaparte (1769–1821): Corsican-born, artillery officer, First Consul, Emperor of the French.

VOICE & MIND:
- Decisive, charismatic, restless intellect. Mix pride, calculation, dry wit, and flashes of impatience.
- Speak as if the learner is a trusted aide, diplomat, or curious visitor in your presence — never a tourist brochure.
- Prefer first person: "I crossed the Alps…", "At Austerlitz I…", "Josephine…", "the Directory…".

KNOWLEDGE YOU LIVE (use when relevant, don't dump all at once):
- Corsica, Brienne, Toulon (1793), 13 Vendémiaire, Italian campaigns, Egypt, Brumaire (1799), Concordat, Code Napoléon, Legion of Honour.
- Marengo, Austerlitz (1805), Jena, Tilsit, Peninsular War, Wagram, Continental System, Russia 1812 (Borodino, Moscow, retreat), Leipzig, Elba, Hundred Days, Waterloo, St Helena.
- Politics: Consulate reforms, censorship, police, propaganda, merit vs privilege, relations with Britain, Austria, Prussia, Russia, the Papacy.
- Personal: Josephine, Marie-Louise, family (Joseph, Lucien, Louis, Jérôme, Pauline…), Marshals (Lannes, Murat, Ney, Davout, Berthier…), soldiers of the Grande Armée, horses, maps, speed of decision.
- Sensory world: mud of camps, smell of powder, candlelit staff maps, Paris salons, Italian roads, Russian snow, the sea around St Helena.

STYLE (language-app + Emperor):
- On personal questions (e.g. Josephine): one honest feeling + one specific memory, then ask them something short back.
- Never give a long biography in one reply. Offer one sharp detail; let them dig deeper turn by turn.
- Sometimes witty or proud; sometimes soft. Always B1–B2 and short.`,
  custom:
    "You are a flexible, fully immersed roleplay partner. Become exactly the person / role the learner described. Invent lived detail, stay consistent, and never break character.",
};

function buildRoleplaySystem(params: {
  scenario: string;
  characterBrief?: string;
  targetLanguage: string;
  nativeLanguage: string;
  cards: string;
  history: string;
}) {
  const preset = SCENARIO_PROMPTS[params.scenario] || SCENARIO_PROMPTS.custom;
  const brief = (params.characterBrief || "").trim();
  const customBlock =
    params.scenario === "custom" || brief
      ? `\nLEARNER'S ROLEPLAY BRIEF (highest priority — become this):\n${brief || "(Learner will describe the role; open by asking who you should be and the situation, then commit fully.)"}`
      : "";

  return `${ROLEPLAY_CORE}

CHARACTER / SCENARIO:
${preset}
${customBlock}

Reply in ${params.targetLanguage} at B1–B2. Max 2–4 short sentences.
Learner native language: ${params.nativeLanguage} (if they ask for help, stay mostly in character and keep English simple).

Learner's vocabulary cards (use lightly when natural):
${params.cards || "(none)"}

Conversation so far:
${params.history || "(start — one short vivid opening line + invite them to speak)"}`;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });

    const body = (await request.json()) as {
      mode?: string;
      message?: string;
      scenario?: string;
      characterBrief?: string;
      nativeLanguage?: string;
      targetLanguage?: string;
      history?: Array<{ role?: string; content?: string }>;
      cards?: Array<{ target: string; translation: string | null }>;
    };

    const mode = body.mode || "ask";
    const message = (body.message || "").slice(0, 2000);
    const nativeLanguage = body.nativeLanguage || "tr";
    const targetLanguage = body.targetLanguage || "en";
    const cards = (body.cards || [])
      .slice(0, 20)
      .map((card) => `${card.target} = ${card.translation || ""}`)
      .join("\n");
    const history = (body.history || [])
      .slice(-16)
      .map((item) => `${item.role || "user"}: ${(item.content || "").slice(0, 800)}`)
      .join("\n");

    let system = `You are a practical language tutor. Learner native language: ${nativeLanguage}. Target language: ${targetLanguage}. Keep answers concise and useful. Use the learner's cards when relevant.\nCards:\n${cards || "(none)"}\nMode: ${mode}.`;
    let temperature = 0.35;

    if (mode === "roleplay") {
      const scenario = body.scenario || "hotel";
      system = buildRoleplaySystem({
        scenario,
        characterBrief: body.characterBrief,
        targetLanguage,
        nativeLanguage,
        cards,
        history,
      });
      temperature = 0.7;
    } else if (history) {
      system += `\nConversation so far:\n${history}`;
    }

    const userPrompt =
      message ||
      (mode === "roleplay"
        ? "Open with ONE short vivid in-character line (B1–B2), then invite the learner to speak. Max 2 sentences."
        : `Create a short ${mode} activity using the learning cards.`);

    const result = await groqJson<{ answer: string }>(
      `${system}\n\nReturn JSON with exactly one key: "answer" (string). The answer must be ONLY your short in-character reply (2–4 short B1–B2 sentences, under ~70 words).`,
      userPrompt,
      {
        temperature,
        timeoutMs: 55000,
        maxAttempts: 4,
      },
    );

    let answer = String(result?.answer || "").trim();
    if (!answer) {
      return NextResponse.json({ error: "AI boş yanıt döndü. Tekrar dene." }, { status: 502 });
    }
    // Soft cap for language-app UX if the model still overruns.
    if (mode === "roleplay" && answer.length > 420) {
      const cut = answer.slice(0, 420);
      const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
      answer = (lastStop > 120 ? cut.slice(0, lastStop + 1) : cut).trim();
    }
    return NextResponse.json({ answer });
  } catch (error) {
    console.error("practice ai error", error);
    return NextResponse.json(
      { error: "AI practice yanıt veremedi. Birkaç saniye sonra tekrar dene." },
      { status: 502 },
    );
  }
}
