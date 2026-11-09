import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolvePlan } from "@/lib/premium";
import { lookupTranslation } from "@/lib/translate-lookup";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { text?: string; from?: string; to?: string };
    const text = (body.text || "").trim();
    if (text.length > 400) return NextResponse.json({ error: "Please translate at most 400 characters at a time." }, { status: 400 });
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

    // Gloss is cheap — always allow Groq when MyMemory misses so the new-card
    // field fills as soon as the user types (not only after tapping the icon).
    const lookup = await lookupTranslation(text, from, to, {
      email,
      allowGroq: true,
    });
    if (lookup.translation) {
      return NextResponse.json({ translation: lookup.translation, via: lookup.via });
    }

    if (lookup.code === "QUOTA") {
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
