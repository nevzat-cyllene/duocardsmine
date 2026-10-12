import { readFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { FREE_TO_LEARN_LIMIT, canAddCard, countToLearn } from "@/lib/plan-limits";
import { isLifetimePremium, resolvePlan } from "@/lib/premium";

export const runtime = "nodejs";
export const maxDuration = 60;

type SeedCard = {
  target: string;
  normalized_target: string;
  translation: string | null;
  example: string | null;
  usage_note: string | null;
  source?: string;
};

async function loadSeed(): Promise<SeedCard[]> {
  const filePath = path.join(process.cwd(), "data", "duo-cards.json");
  const raw = await readFile(filePath, "utf8");
  return JSON.parse(raw) as SeedCard[];
}

export async function POST() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
    // Never seed free / secondary accounts — keeps new inboxes empty.
    if (!isLifetimePremium(user.email)) {
      return NextResponse.json({ ok: true, inserted: 0, skipped: 0, blocked: true });
    }

    const seed = await loadSeed();
    if (!seed.length) return NextResponse.json({ error: "Seed boş." }, { status: 400 });

    const { data: profile } = await supabase
      .from("profiles")
      .select("plan")
      .eq("id", user.id)
      .maybeSingle();
    const plan = resolvePlan(user.email, profile?.plan);

    const { data: progressRows } = await supabase
      .from("card_progress")
      .select("state,review_box,due_at")
      .eq("user_id", user.id);
    const toLearnNow = countToLearn(progressRows || []);
    const gate = canAddCard(plan, toLearnNow);
    if (!gate.ok) {
      return NextResponse.json(
        {
          error: `Free plan: at most ${FREE_TO_LEARN_LIMIT} cards in To Learn at once. Study some into Practiced first, or go Premium.`,
          code: "TO_LEARN_LIMIT",
        },
        { status: 403 },
      );
    }

    const { data: existing } = await supabase
      .from("cards")
      .select("normalized_target")
      .eq("user_id", user.id)
      .is("deck_id", null);

    const existingKeys = new Set((existing || []).map((row) => row.normalized_target));
    let toInsert = seed.filter((card) => card.normalized_target && !existingKeys.has(card.normalized_target));

    if (plan === "FREE") {
      const slots = Math.max(0, FREE_TO_LEARN_LIMIT - toLearnNow);
      toInsert = toInsert.slice(0, slots);
    }

    if (!toInsert.length) {
      return NextResponse.json({ ok: true, inserted: 0, skipped: seed.length, total: seed.length });
    }

    let inserted = 0;
    const batchSize = 50;

    for (let i = 0; i < toInsert.length; i += batchSize) {
      const batch = toInsert.slice(i, i + batchSize);
      const payloads = batch.map((card) => ({
        user_id: user.id,
        target: card.target,
        normalized_target: card.normalized_target,
        translation: card.translation,
        example: card.example,
        usage_note: card.usage_note,
        source: card.source || "duo-export",
        image_url: null as string | null,
      }));

      let { data: created, error } = await supabase.from("cards").insert(payloads).select("id");
      if (error && /image_url|schema cache|column/i.test(error.message)) {
        const legacy = payloads.map(({ image_url: _img, ...rest }) => rest);
        const retry = await supabase.from("cards").insert(legacy).select("id");
        created = retry.data;
        error = retry.error;
      }
      if (error || !created?.length) {
        return NextResponse.json({
          error: error?.message || "Kartlar eklenemedi.",
          inserted,
          remaining: toInsert.length - inserted,
        }, { status: 400 });
      }

      const progressRows = created.map((card) => ({
        card_id: card.id,
        user_id: user.id,
        state: "NEW",
        review_box: 0,
      }));
      const { error: progressError } = await supabase.from("card_progress").insert(progressRows);
      if (progressError) {
        return NextResponse.json({
          error: progressError.message,
          inserted,
        }, { status: 400 });
      }
      inserted += created.length;
    }

    return NextResponse.json({
      ok: true,
      inserted,
      skipped: seed.length - toInsert.length,
      total: seed.length,
    });
  } catch (error) {
    console.error("bulk-import error", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Import failed",
    }, { status: 500 });
  }
}

export async function GET() {
  try {
    const seed = await loadSeed();
    return NextResponse.json({ total: seed.length });
  } catch {
    return NextResponse.json({ total: 0 });
  }
}
