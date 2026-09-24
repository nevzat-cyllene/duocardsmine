import { createClient } from "@/lib/supabase/server";
import { PracticeMode } from "@/components/practice-mode";

export const dynamic = "force-dynamic";

export default async function PracticeModePage({ params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  const supabase = await createClient();
  const { data: cards } = await supabase
    .from("cards")
    .select("id,target,translation,example,example_translation")
    .order("created_at", { ascending: false })
    .limit(500);
  return <PracticeMode mode={mode} cards={cards || []} />;
}
