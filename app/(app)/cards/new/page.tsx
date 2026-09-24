import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { NewCardForm } from "@/components/new-card-form";

export default function NewCardPage() {
  return (
    <div className="mx-auto max-w-xl space-y-2 bg-[#F5F8FA] px-1 pb-6">
      <header className="-mx-1 flex items-center justify-between px-1 py-2">
        <Link href="/" aria-label="Kapat" className="text-muted"><ChevronLeft size={28} /></Link>
        <h1 className="text-lg font-bold tracking-wide">KELİME EKLE</h1>
        <span className="w-7" />
      </header>
      <NewCardForm />
    </div>
  );
}
