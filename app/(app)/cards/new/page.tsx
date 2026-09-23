import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { NewCardForm } from "@/components/new-card-form";

export default function NewCardPage() {
  return <div className="mx-auto max-w-xl space-y-6">
    <Link href="/" className="inline-flex items-center gap-1 text-sm text-muted"><ChevronLeft size={18} /> Geri</Link>
    <header><h1 className="text-3xl font-bold">Yeni kelime</h1><p className="mt-2 text-muted">Bir kelime ekle; detaylarını birlikte zenginleştireceğiz.</p></header>
    <NewCardForm />
  </div>;
}
