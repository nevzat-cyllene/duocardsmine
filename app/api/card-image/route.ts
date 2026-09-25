import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isLongPhrase } from "@/lib/card-image";
import { readFile } from "fs/promises";
import path from "path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;

type ImagePayload = { buffer: Buffer; contentType: string };

const serverCache = new Map<string, ImagePayload & { at: number }>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 12;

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

async function fetchPollinations(prompt: string, size: number): Promise<ImagePayload | null> {
  const key = process.env.POLLINATIONS_API_KEY || process.env.POLLINATIONS_KEY || "";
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
    `https://gen.pollinations.ai/image/${encoded}?${params.toString()}`,
    `https://image.pollinations.ai/prompt/${encoded}?${params.toString()}`,
  ];

  for (const url of urls) {
    try {
      const headers: HeadersInit = { Accept: "image/*" };
      if (key) headers.Authorization = `Bearer ${key}`;
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(25_000) });
      if (!response.ok) continue;
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("image")) continue;
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length < 800 || buffer[0] !== 0xff) continue;
      return { buffer, contentType: "image/jpeg" };
    } catch {
      /* try next */
    }
  }
  return null;
}

async function fetchWikipediaImage(target: string): Promise<ImagePayload | null> {
  const word = target.trim();
  if (!word || /\s/.test(word) || word.length > 32) return null;
  const titles = [word, word.charAt(0).toUpperCase() + word.slice(1)];
  for (const title of titles) {
    try {
      const response = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
        {
          headers: { "Api-User-Agent": "WordNest/1.0 (language flashcards)" },
          signal: AbortSignal.timeout(8_000),
        },
      );
      if (!response.ok) continue;
      const data = (await response.json()) as {
        title?: string;
        type?: string;
        originalimage?: { source?: string };
        thumbnail?: { source?: string };
      };
      if (data.type === "disambiguation") continue;
      const pageTitle = (data.title || "").toLowerCase();
      if (pageTitle !== word.toLowerCase()) continue;
      const src = data.thumbnail?.source || data.originalimage?.source;
      if (!src || /\.svg(\?|$)/i.test(src)) continue;
      const image = await fetch(src, { signal: AbortSignal.timeout(10_000) });
      if (!image.ok) continue;
      const contentType = image.headers.get("content-type") || "image/jpeg";
      if (!contentType.startsWith("image/")) continue;
      const buffer = Buffer.from(await image.arrayBuffer());
      if (buffer.length < 800) continue;
      return { buffer, contentType };
    } catch {
      /* try next title form */
    }
  }
  return null;
}

async function genericSvg() {
  try {
    const file = path.join(process.cwd(), "public", "icons", "generic-word.svg");
    const buffer = await readFile(file);
    return { buffer, contentType: "image/svg+xml" };
  } catch {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect fill="#E8F4FC" width="512" height="512"/><circle cx="256" cy="220" r="72" fill="#90CAF9"/><rect x="176" y="310" width="160" height="24" rx="12" fill="#BBDEFB"/></svg>`;
    return { buffer: Buffer.from(svg), contentType: "image/svg+xml" };
  }
}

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
      const fallback = await genericSvg();
      return new NextResponse(new Uint8Array(fallback.buffer), {
        headers: { "Content-Type": fallback.contentType, "Cache-Control": "public, max-age=86400" },
      });
    }

    const cacheKey = `${target.toLowerCase()}|${scene.toLowerCase()}|${size}`;
    const cached = serverCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return new NextResponse(new Uint8Array(cached.buffer), {
        headers: {
          "Content-Type": cached.contentType,
          "Cache-Control": "public, max-age=604800, stale-while-revalidate=86400",
        },
      });
    }

    const prompt = shortPrompt(target, scene);
    const ai = await fetchPollinations(prompt, size);
    if (ai) {
      serverCache.set(cacheKey, { ...ai, at: Date.now() });
      return new NextResponse(new Uint8Array(ai.buffer), {
        headers: {
          "Content-Type": ai.contentType,
          "Cache-Control": "public, max-age=604800, stale-while-revalidate=86400",
        },
      });
    }

    const wiki = await fetchWikipediaImage(target);
    if (wiki) {
      serverCache.set(cacheKey, { ...wiki, at: Date.now() });
      return new NextResponse(new Uint8Array(wiki.buffer), {
        headers: {
          "Content-Type": wiki.contentType,
          "Cache-Control": "public, max-age=604800",
        },
      });
    }

    const fallback = await genericSvg();
    return new NextResponse(new Uint8Array(fallback.buffer), {
      status: 200,
      headers: { "Content-Type": fallback.contentType, "Cache-Control": "public, max-age=3600" },
    });
  } catch (error) {
    console.error("card-image error", error);
    return NextResponse.json({ error: "Image failed" }, { status: 500 });
  }
}
