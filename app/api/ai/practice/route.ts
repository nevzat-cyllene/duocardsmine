import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";

export const runtime = "nodejs";

const SCENARIO_PROMPTS: Record<string, string> = {
  hotel: "You are a friendly hotel receptionist helping with check-in.",
  restaurant: "You are a waiter at a casual restaurant taking an order.",
  doctor: "You are a doctor speaking kindly with a patient about symptoms.",
  interview: "You are a professional job interviewer.",
  taxi: "You are a taxi driver chatting with a passenger.",
  travel: "You are a travel agent helping plan a trip.",
  shopping: "You are a shop assistant helping a customer find products.",
  emergency: "You are an emergency operator gathering critical information calmly.",
  custom: "You are a flexible roleplay partner. Ask what situation the learner wants, then stay in character.",
};

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });

    const body = await request.json() as {
      mode?: string;
      message?: string;
      scenario?: string;
      nativeLanguage?: string;
      targetLanguage?: string;
      history?: Array<{ role?: string; content?: string }>;
      cards?: Array<{ target: string; translation: string | null }>;
    };

    const mode = body.mode || "ask";
    const message = (body.message || "").slice(0, 1000);
    const nativeLanguage = body.nativeLanguage || "tr";
    const targetLanguage = body.targetLanguage || "en";
    const cards = (body.cards || []).slice(0, 20).map((card) => `${card.target} = ${card.translation || ""}`).join("\n");
    const history = (body.history || [])
      .slice(-8)
      .map((item) => `${item.role || "user"}: ${(item.content || "").slice(0, 400)}`)
      .join("\n");

    let system = `You are a practical language tutor. Learner native language: ${nativeLanguage}. Target language: ${targetLanguage}. Keep answers concise and useful. Use the learner's cards when relevant.\nCards:\n${cards || "(none)"}\nMode: ${mode}.`;

    if (mode === "roleplay") {
      const scenario = body.scenario || "hotel";
      system = `${SCENARIO_PROMPTS[scenario] || SCENARIO_PROMPTS.hotel}
Stay in character. Reply in ${targetLanguage}. Keep turns short (1-3 sentences). Gently recycle vocabulary from the learner's cards when natural.
Learner native language: ${nativeLanguage}.
Cards:\n${cards || "(none)"}
Conversation so far:\n${history || "(start)"}`;
    } else if (history) {
      system += `\nConversation so far:\n${history}`;
    }

    const userPrompt = message || (mode === "roleplay"
      ? "Start the roleplay with your opening line."
      : `Create a short ${mode} activity using the learning cards.`);

    const result = await groqJson<{ answer: string }>(
      `${system}\nReturn JSON with exactly one key: answer.`,
      userPrompt,
    );
    return NextResponse.json(result);
  } catch (error) {
    console.error("practice ai error", error);
    return NextResponse.json({ error: "AI practice yanıt veremedi." }, { status: 502 });
  }
}
