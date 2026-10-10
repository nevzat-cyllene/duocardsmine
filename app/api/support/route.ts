import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { deliverSupportMessage } from "@/lib/support-delivery";
import type { SupportKind } from "@/lib/support";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KINDS = new Set<SupportKind>(["complaint", "suggestion", "request", "wrong_definition"]);

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Oturum açmalısın." }, { status: 401 });
    }

    const body = (await request.json()) as {
      kind?: unknown;
      message?: unknown;
      word?: unknown;
      definition?: unknown;
      uiLanguage?: unknown;
      nativeLanguage?: unknown;
      studyLanguage?: unknown;
    };

    const kind = String(body.kind || "") as SupportKind;
    const message = String(body.message || "").trim();
    if (!KINDS.has(kind) || message.length < 8 || message.length > 4000) {
      return NextResponse.json({ error: "Geçerli bir mesaj yaz." }, { status: 400 });
    }

    const payload = {
      kind,
      message,
      word: String(body.word || "").trim().slice(0, 120) || undefined,
      definition: String(body.definition || "").trim().slice(0, 800) || undefined,
      uiLanguage: String(body.uiLanguage || "").trim().slice(0, 8) || undefined,
      nativeLanguage: String(body.nativeLanguage || "").trim().slice(0, 8) || undefined,
      studyLanguage: String(body.studyLanguage || "").trim().slice(0, 8) || undefined,
      userEmail: user.email,
    };

    // Persist first so nothing is lost if a notify channel blips.
    const { error: dbError } = await supabase.from("support_messages").insert({
      user_id: user.id,
      user_email: user.email,
      kind: payload.kind,
      message: payload.message,
      word: payload.word ?? null,
      definition: payload.definition ?? null,
      ui_language: payload.uiLanguage ?? null,
      native_language: payload.nativeLanguage ?? null,
      study_language: payload.studyLanguage ?? null,
    });

    // Table may not be migrated yet — still try delivery.
    if (dbError) {
      console.warn("support_messages insert", dbError.message);
    }

    const delivery = await deliverSupportMessage(payload);
    return NextResponse.json({
      ok: true,
      stored: !dbError,
      channels: delivery.channels,
    });
  } catch (error) {
    console.error("support error", error);
    return NextResponse.json(
      { error: "Mesaj iletilemedi. Lütfen biraz sonra tekrar dene." },
      { status: 502 },
    );
  }
}
