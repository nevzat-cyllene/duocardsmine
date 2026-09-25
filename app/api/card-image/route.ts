import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildIllustrationPrompt, isLongPhrase } from "@/lib/card-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

function seedFor(text: string) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash % 1_000_000;
}

/**
 * Fast 302 to Pollinations with a meaning-locked mnemonic prompt.
 * Requires a concrete scene — never generate from the bare word alone.
 */
export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const target = (searchParams.get("target") || "").trim().slice(0, 80);
    const scene = (searchParams.get("scene") || "").trim().slice(0, 160);
    const meaning = (searchParams.get("meaning") || "").trim().slice(0, 80);
    const size = Math.min(768, Math.max(128, Number(searchParams.get("size") || 512) || 512));

    if (!target || isLongPhrase(target) || scene.length < 12) {
      return NextResponse.redirect(new URL("/icons/generic-word.svg", request.url), 302);
    }

    const key = (
      process.env.POLLINATIONS_API_KEY ||
      process.env.POLLINATIONS_KEY ||
      process.env.NEXT_PUBLIC_POLLINATIONS_API_KEY ||
      ""
    ).trim();

    const prompt = buildIllustrationPrompt(target, scene, meaning || undefined);
    const params = new URLSearchParams({
      width: String(size),
      height: String(size),
      nologo: "true",
      model: "flux",
      seed: String(seedFor(`${target}|${scene}`)),
    });
    if (key) params.set("key", key);

    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${params.toString()}`;
    return NextResponse.redirect(url, 302);
  } catch (error) {
    console.error("card-image error", error);
    return NextResponse.redirect(new URL("/icons/generic-word.svg", request.url), 302);
  }
}
