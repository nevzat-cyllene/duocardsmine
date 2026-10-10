import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { emptyHomePayload, loadHomePayload } from "@/lib/home-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(emptyHomePayload(), {
        headers: { "Cache-Control": "no-store" },
      });
    }
    const payload = await loadHomePayload(supabase, user.id);
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("home payload error", error);
    return NextResponse.json({ error: "Home could not be loaded." }, { status: 500 });
  }
}
