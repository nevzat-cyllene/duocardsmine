import { createClient } from "@/lib/supabase/server";
import { resolveSupabaseConfig } from "@/lib/supabase/config";
import { LibrarySetPage } from "@/components/library-media-pages";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let userCards: Array<{
    id: string;
    target: string;
    translation: string | null;
    example: string | null;
    image_url: string | null;
    created_at: string;
  }> = [];

  if ((await resolveSupabaseConfig()) && (id === "my-cards" || id.startsWith("deck-"))) {
    const supabase = await createClient();
    let query = supabase
      .from("cards")
      .select("id,target,translation,example,image_url,created_at")
      .order("created_at", { ascending: false })
      .limit(2000);

    if (id.startsWith("deck-")) {
      query = query.eq("deck_id", id.slice("deck-".length));
    }

    const res = await query;
    if (res.data) userCards = res.data;
    else {
      let fallbackQuery = supabase
        .from("cards")
        .select("id,target,translation,example,created_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      if (id.startsWith("deck-")) {
        fallbackQuery = fallbackQuery.eq("deck_id", id.slice("deck-".length));
      }
      const fallback = await fallbackQuery;
      userCards = (fallback.data || []).map((card) => ({ ...card, image_url: null }));
    }
  }

  return <LibrarySetPage id={id} userCards={userCards} />;
}
