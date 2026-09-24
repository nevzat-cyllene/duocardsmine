import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { EditCardForm } from "@/components/edit-card-form";

export const dynamic = "force-dynamic";

export default async function EditCardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: card } = await supabase
    .from("cards")
    .select("id,target,translation,definition,example,example_translation,part_of_speech,usage_note,synonyms,image_url")
    .eq("id", id)
    .maybeSingle();
  if (!card) notFound();

  const normalized = {
    ...card,
    synonyms: Array.isArray(card.synonyms) ? card.synonyms.map(String) : [],
  };

  return (
    <div className="mx-auto max-w-xl space-y-2 bg-[#F5F8FA] px-1 pb-6">
      <Link href={`/cards/${id}`} className="inline-flex items-center gap-1 px-1 py-2 text-sm text-muted">
        <ChevronLeft size={18} /> Geri
      </Link>
      <EditCardForm card={normalized} />
    </div>
  );
}
