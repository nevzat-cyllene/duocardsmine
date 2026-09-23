import Link from "next/link";
import { ChevronLeft, WandSparkles } from "lucide-react";

export default function NewCardPage() {
  return <div className="mx-auto max-w-xl space-y-6">
    <Link href="/" className="inline-flex items-center gap-1 text-sm text-muted"><ChevronLeft size={18} /> Geri</Link>
    <header><h1 className="text-3xl font-bold">Yeni kelime</h1><p className="mt-2 text-muted">Bir kelime ekle; detaylarını birlikte zenginleştireceğiz.</p></header>
    <form className="app-card space-y-5 p-5">
      <label className="block"><span className="mb-2 block text-sm font-medium">Kelime veya ifade</span><input required name="target" placeholder="ör. overwhelm" className="h-12 w-full rounded-2xl border border-border bg-background px-4 outline-none ring-accent focus:ring-2" /></label>
      <label className="block"><span className="mb-2 block text-sm font-medium">Türkçe karşılığı <span className="font-normal text-muted">(isteğe bağlı)</span></span><input name="translation" placeholder="ör. bunaltmak" className="h-12 w-full rounded-2xl border border-border bg-background px-4 outline-none ring-accent focus:ring-2" /></label>
      <button disabled type="button" className="tap-target w-full cursor-not-allowed bg-accent font-semibold text-white opacity-60"><WandSparkles size={18} className="mr-2" /> Supabase bağlantısı bekleniyor</button>
      <p className="text-center text-xs text-muted">Kart kaydı ve AI ile zenginleştirme 2. fazda aktif olacak.</p>
    </form>
  </div>;
}
