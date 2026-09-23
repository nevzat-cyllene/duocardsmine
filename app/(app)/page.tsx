import Link from "next/link";
import { ArrowRight, Flame, Plus, Sparkles } from "lucide-react";
import { SectionHeading } from "@/components/section-heading";

export default function DashboardPage() {
  return <div className="space-y-7">
    <header className="flex items-start justify-between pt-2"><div><p className="text-sm text-muted">Hoş geldin</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Bugün ne öğrenelim?</h1></div><div className="flex items-center gap-1 rounded-full bg-orange-100 px-3 py-2 text-sm font-semibold text-orange-700 dark:bg-orange-950 dark:text-orange-300"><Flame size={17} /> 0</div></header>
    <section className="rounded-[2rem] bg-accent p-6 text-white shadow-soft"><div className="flex items-start justify-between"><div><p className="text-sm text-white/75">Bugünkü hedef</p><p className="mt-2 text-4xl font-bold">0 <span className="text-lg font-medium text-white/75">/ 10 kart</span></p></div><Sparkles className="text-white/80" /></div><div className="mt-5 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full w-0 rounded-full bg-white" /></div><Link href="/learn" className="tap-target mt-5 w-full bg-white font-semibold text-accent">Öğrenmeye başla <ArrowRight size={18} className="ml-2" /></Link></section>
    <section><SectionHeading title="Hızlı işlemler" /><div className="grid grid-cols-2 gap-3"><Link href="/cards/new" className="app-card flex items-center gap-3 p-4"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/10 text-accent"><Plus size={20} /></span><span className="text-sm font-semibold">Kelime ekle</span></Link><Link href="/library" className="app-card flex items-center gap-3 p-4"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300"><Sparkles size={20} /></span><span className="text-sm font-semibold">Destelerim</span></Link></div></section>
    <section><SectionHeading title="İlerlemen" /><div className="grid grid-cols-3 gap-3"><Stat label="Öğrenilecek" value="0" /><Stat label="Bilinen" value="0" /><Stat label="Öğrenildi" value="0" /></div></section>
  </div>;
}

function Stat({ label, value }: { label: string; value: string }) { return <div className="app-card p-4"><p className="text-2xl font-bold">{value}</p><p className="mt-1 text-xs text-muted">{label}</p></div>; }
