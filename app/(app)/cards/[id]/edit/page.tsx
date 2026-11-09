import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CloseButton } from "@/components/close-button";
import { EditCardForm } from "@/components/edit-card-form";

export const dynamic = "force-dynamic";

export default async function EditCardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: card } = await supabase
    .from("cards")
    .select("id,target,translation,definition,example,example_translation,part_of_speech,usage_note,synonyms,image_url,notes,study_language")
    .eq("id", id)
    .maybeSingle();
  if (!card) notFound();

  const normalized = {
    ...card,
    synonyms: Array.isArray(card.synonyms) ? card.synonyms.map(String) : [],
  };

  return (
    <div className="min-h-screen bg-[#F3F7FB] -mx-3 px-0 pb-6 sm:-mx-4">
      <header className="flex items-center justify-end px-3 pt-2">
        <CloseButton fallbackHref="/" />
      </header>
      <EditCardForm card={normalized} />
    </div>
  );
}
