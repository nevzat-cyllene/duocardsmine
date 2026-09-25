import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildIllustrationPrompt, isLongPhrase } from "@/lib/card-image";
import { readFile } from "fs/promises";
import path from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type ImagePayload = { buffer: Buffer; contentType: string };

const serverCache = new Map<string, ImagePayload & { at: number }>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 12;

function seedFor(text: string) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash % 1_000_000;
}

function detectImage(buffer: Buffer): string | null {
  if (buffer.length < 24) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return "image/jpeg";
  if (buffer[0] === 0x89 && buffer[1] === 0x50) return "image/png";
  if (buffer.toString("utf8", 0, 4) === "RIFF" && buffer.toString("utf8", 8, 12) === "WEBP") return "image/webp";
  return null;
}

async function genericSvg(): Promise<ImagePayload> {
  try {
    const file = path.join(process.cwd(), "public", "icons", "generic-word.svg");
    return { buffer: await readFile(file), contentType: "image/svg+xml" };
  } catch {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect fill="#E8F4FC" width="512" height="512"/><circle cx="256" cy="220" r="72" fill="#90CAF9"/></svg>`;
    return { buffer: Buffer.from(svg), contentType: "image/svg+xml" };
  }
}

async function fetchPollinations(prompt: string, size: number, key: string): Promise<ImagePayload | null> {
  const params = new URLSearchParams({
    width: String(size),
    height: String(size),
    nologo: "true",
    model: "flux",
    seed: String(seedFor(prompt)),
  });
  if (key) params.set("key", key);
  const encoded = encodeURIComponent(prompt);
  const urls = [
    `https://image.pollinations.ai/prompt/${encoded}?${params.toString()}`,
    `https://gen.pollinations.ai/image/${encoded}?${params.toString()}`,
  ];

  for (const url of urls) {
    try {
      const headers: HeadersInit = { Accept: "image/*" };
      if (key) headers.Authorization = `Bearer ${key}`;
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(22_000) });
      if (!response.ok) continue;
      const buffer = Buffer.from(await response.arrayBuffer());
      const detected = detectImage(buffer);
      if (!detected) continue;
      return { buffer, contentType: detected };
    } catch {
      /* try next */
    }
  }
  return null;
}

/**
 * Proxy Pollinations (WordUp-style: meaning-locked scene → AI image).
 * Returns bytes so the client never depends on cross-origin redirects.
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
    const size = Math.min(512, Math.max(128, Number(searchParams.get("size") || 384) || 384));

    const key = (
      process.env.POLLINATIONS_API_KEY ||
      process.env.POLLINATIONS_KEY ||
      process.env.NEXT_PUBLIC_POLLINATIONS_API_KEY ||
      ""
    ).trim();

    if (!target || isLongPhrase(target) || scene.length < 8) {
      const fallback = await genericSvg();
      return new NextResponse(new Uint8Array(fallback.buffer), {
        headers: { "Content-Type": fallback.contentType, "Cache-Control": "public, max-age=300" },
      });
    }

    const cacheKey = `${target.toLowerCase()}|${scene.toLowerCase()}|${size}`;
    const cached = serverCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS && !cached.contentType.includes("svg")) {
      return new NextResponse(new Uint8Array(cached.buffer), {
        headers: {
          "Content-Type": cached.contentType,
          "Cache-Control": "public, max-age=604800",
        },
      });
    }

    const prompt = buildIllustrationPrompt(target, scene, meaning || undefined);
    const ai = await fetchPollinations(prompt, size, key);
    if (ai) {
      serverCache.set(cacheKey, { ...ai, at: Date.now() });
      return new NextResponse(new Uint8Array(ai.buffer), {
        headers: {
          "Content-Type": ai.contentType,
          "Cache-Control": "public, max-age=604800",
        },
      });
    }

    const fallback = await genericSvg();
    return new NextResponse(new Uint8Array(fallback.buffer), {
      headers: { "Content-Type": fallback.contentType, "Cache-Control": "public, max-age=120" },
    });
  } catch (error) {
    console.error("card-image error", error);
    return NextResponse.json({ error: "Image failed" }, { status: 500 });
  }
}
