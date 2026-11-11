import { notFound } from "next/navigation";
import { CardInfoChat } from "@/components/card-info-chat";
import { createClient } from "@/lib/supabase/server";
import { resolveSupabaseConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function CardInfoPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await resolveSupabaseConfig())) {
    return (
      <div className="app-card p-6">
        <h1 className="text-xl font-bold">Supabase bağlantısı eksik</h1>
      </div>
    );
  }

  const { id } = await params;
  const supabase = await createClient();
  const { data: card } = await supabase
    .from("cards")
    .select("id,target,translation")
    .eq("id", id)
    .maybeSingle();

  if (!card) notFound();

  return (
    <CardInfoChat
      cardId={card.id}
      target={card.target}
      translation={card.translation}
    />
  );
}
