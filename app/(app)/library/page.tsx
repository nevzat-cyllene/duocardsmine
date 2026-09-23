import Link from "next/link";
import { FolderOpen, Plus, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  if (!getSupabaseConfig()) return <div className="app-card p-6"><h1 className="text-xl font-bold">Supabase bağlantısı eksik</h1><p className="mt-2 text-sm text-muted">Vercel ortam değişkenlerini ekleyip yeniden deploy et.</p></div>;
  const supabase = await createClient();
  const { data: cards, error } = await supabase.from("cards").select("id,target,translation,created_at").order("created_at", { ascending: false }).limit(50);
  return <div className="space-y-6"><header className="flex items-end justify-between"><div><p className="text-sm text-muted">Kütüphane</p><h1 className="mt-1 text-3xl font-bold">Kelimelerin</h1></div><Link href="/cards/new" className="tap-target bg-accent px-3 text-sm font-semibold text-white"><Plus size={17} className="mr-1" /> Ekle</Link></header>
    {error ? <div className="app-card p-5 text-sm text-red-700 dark:text-red-200">Kartlar yüklenemedi. Supabase tablolarının kurulu olduğundan emin ol.</div> : cards?.length ? <div className="space-y-3">{cards.map((card) => <Link key={card.id} href={`/cards/${card.id}`} className="app-card flex items-center justify-between p-5"><div><p className="font-semibold">{card.target}</p><p className="mt-1 text-sm text-muted">{card.translation || "Çeviri eklenmedi"}</p></div><ArrowRight size={18} className="text-muted" /></Link>)}</div> : <div className="app-card flex flex-col items-center px-6 py-14 text-center"><FolderOpen className="text-muted" size={42} /><h2 className="mt-4 text-lg font-semibold">Henüz kart yok</h2><p className="mt-2 max-w-xs text-sm text-muted">İlk kelimeni eklediğinde burada görünecek.</p><Link href="/cards/new" className="tap-target mt-6 bg-accent font-semibold text-white"><Plus size={18} className="mr-2" /> Kelime ekle</Link></div>}
  </div>;
}
