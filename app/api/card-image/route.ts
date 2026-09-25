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
  return `${target.trim()} simple clear educational illustration`;
}

function detectImage(buffer: Buffer): string | null {
  if (buffer.length < 24) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return "image/jpeg";
  if (buffer[0] === 0x89 && buffer[1] === 0x50) return "image/png";
  if (buffer.toString("utf8", 0, 4) === "RIFF" && buffer.toString("utf8", 8, 12) === "WEBP") return "image/webp";
  if (buffer.toString("utf8", 0, 5) === "<svg " || buffer.toString("utf8", 0, 4) === "<svg") return "image/svg+xml";
  return null;
}

async function fetchPollinations(prompt: string, size: number): Promise<ImagePayload | null> {
  const key = (process.env.POLLINATIONS_API_KEY || process.env.POLLINATIONS_KEY || "").trim();
  if (!key) {
    console.warn("card-image: POLLINATIONS_API_KEY missing");
  }

  const encoded = encodeURIComponent(prompt);
  // Prefer image.pollinations.ai — gen.* often forbids flux on publishable (pk_) keys.
  const hosts = [
    () => {
      const params = new URLSearchParams({
        width: String(size),
        height: String(size),
        nologo: "true",
        model: "flux",
        seed: String(seedFor(prompt)),
      });
      if (key) params.set("key", key);
      return `https://image.pollinations.ai/prompt/${encoded}?${params.toString()}`;
    },
    () => {
      const params = new URLSearchParams({
        width: String(size),
        height: String(size),
        nologo: "true",
        model: "flux",
        seed: String(seedFor(prompt)),
      });
      if (key) params.set("key", key);
      return `https://gen.pollinations.ai/image/${encoded}?${params.toString()}`;
    },
  ];

  for (const build of hosts) {
    const url = build();
    try {
      const headers: HeadersInit = { Accept: "image/*,*/*" };
      if (key) headers.Authorization = `Bearer ${key}`;
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(28_000) });
      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        console.warn("card-image pollinations fail", response.status, errText.slice(0, 160));
        continue;
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      const detected = detectImage(buffer);
      if (!detected || detected === "image/svg+xml") continue;
      return { buffer, contentType: detected };
    } catch (error) {
      console.warn("card-image pollinations error", error);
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
      const buffer = Buffer.from(await image.arrayBuffer());
      const detected = detectImage(buffer) || (image.headers.get("content-type") || "").split(";")[0];
      if (!detected || !detected.startsWith("image/") || detected.includes("svg")) continue;
      if (buffer.length < 800) continue;
      return { buffer, contentType: detected };
    } catch {
      /* try next */
    }
  }
  return null;
}

async function genericSvg(): Promise<ImagePayload> {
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
        headers: { "Content-Type": fallback.contentType, "Cache-Control": "public, max-age=300" },
      });
    }

    const cacheKey = `${target.toLowerCase()}|${scene.toLowerCase()}|${size}`;
    const cached = serverCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS && !cached.contentType.includes("svg")) {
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
      headers: { "Content-Type": fallback.contentType, "Cache-Control": "public, max-age=120" },
    });
  } catch (error) {
    console.error("card-image error", error);
    return NextResponse.json({ error: "Image failed" }, { status: 500 });
  }
}
