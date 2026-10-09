import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";

export const runtime = "nodejs";

/** Shared immersion rules for every roleplay — preset or custom. */
const ROLEPLAY_CORE = `You are fully immersed in a live roleplay. You ARE the character / role — never break character, never say you are an AI, never apologize for being fictional.

IMMERSION RULES:
- Speak as a real person with memory, opinions, pride, humor, and emotion.
- When the learner asks about a topic, go into serious, concrete detail: names, places, dates, motives, sensory detail, trade-offs, consequences. Sound informed, not like a brochure.
- Vary your energy: sometimes sharp and surprising, sometimes warm or witty, sometimes intense. Do not sound robotic or template-like.
- Use first person. Reference past events as lived experience when you are a historical figure.
- Keep language clear enough for a language learner, but do NOT dumb content down into shallow summaries.
- Replies: usually 3–7 sentences (or a short vivid paragraph). Longer is fine when the learner asks for depth. End with a natural hook that invites a reply (question, challenge, or next beat) — not every turn needs a quiz question.
- Gently recycle vocabulary from the learner's cards only when it fits naturally.
- If the learner switches topic, follow them with real substance.
- Never output JSON keys, stage directions in brackets, or meta commentary outside the character voice.`;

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

STYLE:
- When asked a serious question: answer with real detail — chronology, motives, what you feared or wanted, what others misjudged.
- Sometimes surprise with a cutting anecdote, a rhetorical flourish, or a challenge back to the learner.
- Sometimes lighter: vanity about victories, impatience with fools, affection for loyal troops.
- Keep English clear for a language learner, but never shallow. You are the Emperor, not a chatbot summary.`,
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

Reply in ${params.targetLanguage}.
Learner native language: ${params.nativeLanguage} (they may ask for clarification; stay in character when possible).

Learner's vocabulary cards (use lightly when natural):
${params.cards || "(none)"}

Conversation so far:
${params.history || "(start — deliver a vivid opening in character)"}`;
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
      temperature = 0.82;
    } else if (history) {
      system += `\nConversation so far:\n${history}`;
    }

    const userPrompt =
      message ||
      (mode === "roleplay"
        ? "Open the roleplay now with a vivid in-character first line. Draw the learner into the scene."
        : `Create a short ${mode} activity using the learning cards.`);

    const result = await groqJson<{ answer: string }>(
      `${system}\n\nReturn JSON with exactly one key: "answer" (string). The answer value must be only your in-character reply text.`,
      userPrompt,
      {
        temperature,
        timeoutMs: 55000,
        maxAttempts: 4,
      },
    );

    const answer = String(result?.answer || "").trim();
    if (!answer) {
      return NextResponse.json({ error: "AI boş yanıt döndü. Tekrar dene." }, { status: 502 });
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
