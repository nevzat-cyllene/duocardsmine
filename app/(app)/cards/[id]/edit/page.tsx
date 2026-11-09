import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CloseButton } from "@/components/close-button";
import { EditCardForm } from "@/components/edit-card-form";

export const dynamic = "force-dynamic";

export default async function EditCardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const fields = "id,target,translation,definition,example,example_translation,part_of_speech,usage_note,synonyms,image_url,notes";
  let { data: card, error } = await supabase
    .from("cards")
    .select(`${fields},study_language`)
    .eq("id", id)
    .maybeSingle();
  if (error?.code === "42703" && error.message.includes("study_language")) {
    const legacy = await supabase.from("cards").select(fields).eq("id", id).maybeSingle();
    card = legacy.data ? { ...legacy.data, study_language: "en" } as typeof card : null;
    error = legacy.error;
  }
  if (error) throw new Error("Card could not be loaded.");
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
