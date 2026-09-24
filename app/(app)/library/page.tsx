import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { LibraryHeader, LibraryList } from "@/components/library-list";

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
  let { data: cards } = await supabase
    .from("cards")
    .select("id,target,translation,example,image_url,created_at")
    .order("created_at", { ascending: false })
    .limit(2000);

  if (!cards) {
    const fallback = await supabase
      .from("cards")
      .select("id,target,translation,example,created_at")
      .order("created_at", { ascending: false })
      .limit(2000);
    cards = (fallback.data || []).map((card) => ({ ...card, image_url: null }));
  }

  return (
    <div className="space-y-4">
      <LibraryHeader />
      <LibraryList cards={cards || []} />
    </div>
  );
}
