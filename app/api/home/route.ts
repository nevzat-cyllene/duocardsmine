import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { emptyHomePayload, loadHomePayload } from "@/lib/home-data";
import { COOKIE_TARGET } from "@/lib/language-boot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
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

    const url = new URL(request.url);
    const jar = await cookies();
    const preferred =
      url.searchParams.get("lang")
      || url.searchParams.get("study")
      || jar.get(COOKIE_TARGET)?.value
      || null;

    const payload = await loadHomePayload(supabase, user.id, preferred);
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("home payload error", error);
    return NextResponse.json({ error: "Home could not be loaded." }, { status: 500 });
  }
}
