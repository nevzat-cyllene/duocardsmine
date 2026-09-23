import Link from "next/link";
import { ChevronLeft, Volume2 } from "lucide-react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function CardPage({ params }: { params: Promise<{ id: string }> }) {
  if (!getSupabaseConfig()) return <div className="app-card p-6"><h1 className="text-xl font-bold">Supabase bağlantısı eksik</h1><p className="mt-2 text-sm text-muted">Vercel ortam değişkenlerini ekleyip yeniden deploy et.</p></div>;
  const { id } = await params;
  const supabase = await createClient();
  const { data: card } = await supabase.from("cards").select("*,card_progress(state,review_box,due_at,total_reviews,correct_reviews,incorrect_reviews)").eq("id", id).maybeSingle();
  if (!card) notFound();
  const progress = Array.isArray(card.card_progress) ? card.card_progress[0] : card.card_progress;
  return <div className="mx-auto max-w-2xl space-y-5"><Link href="/library" className="inline-flex items-center gap-1 text-sm text-muted"><ChevronLeft size={18} /> Kütüphane</Link><section className="rounded-[2rem] bg-accent p-7 text-white"><p className="text-sm text-white/75">Kelime çalışma alanı</p><h1 className="mt-3 text-4xl font-bold">{card.target}</h1><div className="mt-3 flex items-center gap-2 text-white/85"><Volume2 size={19} /> {card.phonetic || "Telaffuz henüz eklenmedi"}</div><p className="mt-5 text-xl">{card.translation || "Çeviri eklenmedi"}</p></section><section className="grid gap-3 sm:grid-cols-2"><Info title="Tanım" value={card.definition || "Tanım henüz eklenmedi."} /><Info title="Örnek" value={card.example || "Örnek cümle henüz eklenmedi."} /><Info title="Öğrenme durumu" value={progress?.state || "NEW"} /><Info title="Tekrar" value={`${progress?.total_reviews || 0} toplam tekrar`} /></section><div className="app-card p-5"><h2 className="font-semibold">Kelimeye özel AI</h2><p className="mt-2 text-sm text-muted">Bu kelime hakkında soru sorma alanı bir sonraki AI fazında aktif olacak.</p></div></div>;
}

function Info({ title, value }: { title: string; value: string }) { return <div className="app-card p-5"><p className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</p><p className="mt-2 leading-7">{value}</p></div>; }
