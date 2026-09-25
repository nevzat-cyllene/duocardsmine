import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isLongPhrase } from "@/lib/card-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

function seedFor(text: string) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash % 1_000_000;
}

function shortPrompt(target: string, scene: string) {
  const cleanScene = scene.replace(/\s+/g, " ").trim().slice(0, 110);
  if (cleanScene.length >= 8) return cleanScene;
  return target.trim().slice(0, 60);
}

function pollinationsRedirectUrl(prompt: string, size: number, key: string) {
  const params = new URLSearchParams({
    width: String(size),
    height: String(size),
    nologo: "true",
    model: "flux",
    seed: String(seedFor(prompt)),
  });
  if (key) params.set("key", key);
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${params.toString()}`;
}

/**
 * Fast path: 302 redirect to Pollinations so Vercel doesn't time out buffering the image.
 * Publishable keys (pk_) are intended for this kind of URL use.
 */
export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const target = (searchParams.get("target") || "").trim().slice(0, 80);
    const scene = (searchParams.get("scene") || "").trim().slice(0, 160);
    const size = Math.min(768, Math.max(128, Number(searchParams.get("size") || 512) || 512));

    if (!target || isLongPhrase(target)) {
      return NextResponse.redirect(new URL("/icons/generic-word.svg", request.url), 302);
    }

    const key = (process.env.POLLINATIONS_API_KEY || process.env.POLLINATIONS_KEY || process.env.NEXT_PUBLIC_POLLINATIONS_API_KEY || "").trim();
    const prompt = shortPrompt(target, scene);
    const url = pollinationsRedirectUrl(prompt, size, key);
    return NextResponse.redirect(url, 302);
  } catch (error) {
    console.error("card-image error", error);
    return NextResponse.redirect(new URL("/icons/generic-word.svg", request.url), 302);
  }
}
