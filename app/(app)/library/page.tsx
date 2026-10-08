import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { LibraryHub } from "@/components/library-hub";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  if (!getSupabaseConfig()) {
    return (
      <div className="app-card p-6">
        <h1 className="text-xl font-bold">Supabase bağlantısı eksik</h1>
        <p className="mt-2 text-sm text-muted">Vercel ortam değişkenlerini ekleyip yeniden deploy et.</p>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  let cards: Array<{
    id: string;
    target: string;
    translation: string | null;
    example: string | null;
    image_url: string | null;
    created_at: string;
    updated_at?: string | null;
  }> = [];

  let decks: Array<{
    id: string;
    name: string;
    description: string | null;
    created_at: string;
    updated_at?: string | null;
    card_count?: number;
  }> = [];

  if (user) {
    const cardsRes = await supabase
      .from("cards")
      .select("id,target,translation,example,image_url,created_at,updated_at")
      .order("updated_at", { ascending: false })
      .limit(2000);

    if (cardsRes.data) {
      cards = cardsRes.data;
    } else {
      const fallback = await supabase
        .from("cards")
        .select("id,target,translation,example,created_at")
        .order("created_at", { ascending: false })
        .limit(2000);
      cards = (fallback.data || []).map((card) => ({ ...card, image_url: null, updated_at: null }));
    }

    const decksRes = await supabase
      .from("decks")
      .select("id,name,description,created_at,updated_at")
      .is("archived_at", null)
      .order("updated_at", { ascending: false })
      .limit(50);

    if (decksRes.data?.length) {
      const counts = await Promise.all(
        decksRes.data.map(async (deck) => {
          const { count } = await supabase
            .from("cards")
            .select("id", { count: "exact", head: true })
            .eq("deck_id", deck.id);
          return { ...deck, card_count: count || 0 };
        }),
      );
      decks = counts;
    }
  }

  return <LibraryHub cards={cards} decks={decks} />;
}
