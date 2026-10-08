import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { groqJson } from "@/lib/ai/groq";
import { resolvePlan } from "@/lib/premium";

export const runtime = "nodejs";

function isQuotaMessage(text: string) {
  const upper = text.toUpperCase();
  return (
    upper.includes("MYMEMORY WARNING") ||
    upper.includes("YOU USED ALL AVAILABLE FREE TRANSLATIONS") ||
    upper.includes("QUERY LENGTH LIMIT EXCEEDED") ||
    upper.includes("NO MORE TRANSLATIONS AVAILABLE")
  );
}

async function translateWithMyMemory(text: string, from: string, to: string, email?: string | null) {
  const params = new URLSearchParams({
    q: text,
    langpair: `${from}|${to}`,
  });
  // Valid email raises MyMemory free quota (IP 5k → email 50k chars/day).
  const de = email || process.env.MYMEMORY_EMAIL || process.env.TRANSLATE_EMAIL;
  if (de) params.set("de", de);

  const response = await fetch(`https://api.mymemory.translated.net/get?${params.toString()}`, {
    cache: "no-store",
  });
  const data = (await response.json()) as {
    responseData?: { translatedText?: string };
    responseStatus?: number | string;
  };
  const translation = String(data.responseData?.translatedText || "").trim();
  if (isQuotaMessage(translation)) {
    return { ok: false as const, code: "QUOTA" as const, translation: "" };
  }
  if (!translation || translation.toLowerCase() === text.toLowerCase()) {
    return { ok: false as const, code: "EMPTY" as const, translation: "" };
  }
  return { ok: true as const, translation };
}

async function translateWithGroq(text: string, from: string, to: string) {
  const result = await groqJson<{ translation: string }>(
    `You are a precise bilingual translator. Translate from ${from} to ${to}. Keep meaning natural. Return JSON with exactly one key: translation. Do not add notes, brackets, or commentary.`,
    text,
  );
  const translation = String(result.translation || "").trim();
  if (!translation || isQuotaMessage(translation)) return "";
  return translation;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { text?: string; from?: string; to?: string };
    const text = (body.text || "").trim().slice(0, 400);
    if (text.length < 1) return NextResponse.json({ translation: "" });

    const from = body.from || "en";
    const to = body.to || "tr";

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const email = user?.email || null;

    let plan: "FREE" | "PREMIUM" = "FREE";
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("plan")
        .eq("id", user.id)
        .maybeSingle();
      plan = resolvePlan(email, profile?.plan);

      // Keep lifetime premium persisted in DB.
      if (plan === "PREMIUM" && profile?.plan !== "PREMIUM") {
        void supabase
          .from("profiles")
          .update({ plan: "PREMIUM", updated_at: new Date().toISOString() })
          .eq("id", user.id);
      }
    }

    const primary = await translateWithMyMemory(text, from, to, email);
    if (primary.ok) {
      return NextResponse.json({ translation: primary.translation });
    }

    // Premium / lifetime: never show raw MyMemory quota spam — fall back to Groq.
    if (plan === "PREMIUM" && process.env.GROQ_API_KEY) {
      try {
        const fallback = await translateWithGroq(text, from, to);
        if (fallback) return NextResponse.json({ translation: fallback, via: "pro" });
      } catch (error) {
        console.error("groq translate fallback", error);
      }
    }

    if (primary.code === "QUOTA") {
      return NextResponse.json(
        {
          translation: "",
          code: "QUOTA",
          error:
            plan === "PREMIUM"
              ? "Çeviri servisi geçici olarak yoğun. Biraz sonra tekrar dene."
              : "Günlük ücretsiz çeviri kotası doldu. Sınırsız çeviri için Pro moda geç.",
        },
        { status: 429 },
      );
    }

    return NextResponse.json({ translation: "" });
  } catch (error) {
    console.error("translate error", error);
    return NextResponse.json({ translation: "" }, { status: 500 });
  }
}
