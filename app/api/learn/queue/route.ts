import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { COOKIE_TARGET } from "@/lib/language-boot";
import { loadLearnQueue } from "@/lib/learn-queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const url = new URL(request.url);
    const jar = await cookies();
    const preferred =
      url.searchParams.get("lang")
      || url.searchParams.get("study")
      || jar.get(COOKIE_TARGET)?.value
      || null;

    const payload = await loadLearnQueue(supabase, user.id, preferred);
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("learn queue error", error);
    return NextResponse.json({ error: "Queue could not be loaded." }, { status: 500 });
  }
}
