import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { loadLearnQueue } from "@/lib/learn-queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const payload = await loadLearnQueue(supabase, user.id);
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("learn queue error", error);
    return NextResponse.json({ error: "Queue could not be loaded." }, { status: 500 });
  }
}
