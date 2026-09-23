import Link from "next/link";
import { ChevronLeft, Store } from "lucide-react";
import { NewCardForm } from "@/components/new-card-form";

export default function NewCardPage() {
  return <div className="mx-auto max-w-xl space-y-5">
    <header className="-mx-4 flex items-center justify-between bg-surface px-5 py-3"><Link href="/" aria-label="Kapat" className="text-muted"><ChevronLeft size={28} /></Link><h1 className="text-lg font-bold">KELİME EKLE</h1><span className="w-7" /></header>
    <div className="flex h-40 items-center justify-center rounded-[2rem] bg-gradient-to-b from-sky-50 to-cyan-100 dark:from-sky-950 dark:to-cyan-950"><div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-white text-accent shadow-md dark:bg-slate-900"><Store size={55} strokeWidth={1.4} /></div></div>
    <p className="px-1 text-center text-sm text-muted">Kelimeyi yaz, AI anlamını ve doğal kullanımlarını hazırlasın.</p>
    <NewCardForm />
  </div>;
}
