import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const supabase = await createClient(); const { data: { user } } = await supabase.auth.getUser(); if (!user) return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });
    const body = await request.json() as { mode?: string; message?: string; cards?: Array<{ target: string; translation: string | null }> }; const mode = body.mode || "ask"; const message = (body.message || "").slice(0, 1000); const cards = (body.cards || []).slice(0, 20).map((card) => `${card.target} = ${card.translation || ""}`).join("\n");
    const result = await groqJson<{ answer: string }>(`You are a practical language tutor. The learner is studying English with Turkish support. Keep the answer concise, useful, and appropriate for the learner's cards. Mode: ${mode}. Learning cards:\n${cards}\nReturn JSON with exactly one key: answer.`, message || `Create a short ${mode} activity using the learning cards.`);
    return NextResponse.json(result);
  } catch (error) { console.error("practice ai error", error); return NextResponse.json({ error: "AI practice yanıt veremedi." }, { status: 502 }); }
}
