import Link from "next/link";
import { Brain, ChevronLeft } from "lucide-react";

export default function LearnPage() { return <div className="space-y-6"><Link href="/" className="inline-flex items-center gap-1 text-sm text-muted"><ChevronLeft size={18} /> Ana sayfa</Link><div className="pt-8 text-center"><div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-accent/10 text-accent"><Brain size={36} /></div><h1 className="mt-6 text-3xl font-bold">Öğrenme kuyruğun boş</h1><p className="mx-auto mt-3 max-w-sm text-muted">İlk kelimeni eklediğinde burada kişisel tekrar programın görünecek.</p><Link href="/cards/new" className="tap-target mt-7 bg-accent font-semibold text-white">İlk kelimeyi ekle</Link></div></div>; }
