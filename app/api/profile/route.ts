import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const ALLOWED = new Set(["tr", "en", "de", "es", "fr", "ku"]);

export async function PATCH(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json() as { native_language?: string; target_language?: string; cefr_level?: string };
    const patch: Record<string, string> = { updated_at: new Date().toISOString() };
    if (body.native_language && ALLOWED.has(body.native_language)) patch.native_language = body.native_language;
    if (body.target_language && ALLOWED.has(body.target_language)) patch.target_language = body.target_language;
    if (body.cefr_level && typeof body.cefr_level === "string") patch.cefr_level = body.cefr_level.slice(0, 8);

    const { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
    if (error) return NextResponse.json({ error: "Profile could not be updated." }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("profile patch error", error);
    return NextResponse.json({ error: "Profile update failed." }, { status: 500 });
  }
}
