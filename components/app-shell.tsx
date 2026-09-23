"use client";

import Link from "next/link";
import { BookOpen, Brain, Library, UserRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/components/language-provider";

const items = [
  { href: "/", label: "Learning", icon: Brain },
  { href: "/library", label: "Kütüphane", icon: Library },
  { href: "/practice", label: "Pratik", icon: BookOpen },
  { href: "/profile", label: "Profil", icon: UserRound },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { language, toggleLanguage } = useLanguage();
  const labels = language === "tr" ? { learning: "Öğrenme", practice: "Pratik", library: "Kütüphane", profile: "Hesap" } : { learning: "Learning", practice: "Practice", library: "Library", profile: "Account" };
  const localizedItems = items.map((item, index) => ({ ...item, label: [labels.learning, labels.practice, labels.library, labels.profile][index] }));
  return (
    <div className="min-h-screen bg-background pb-24">
      <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-5 sm:px-6">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md">
        <div className="mx-auto flex max-w-xl items-center justify-between">
          {localizedItems.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return <Link key={href} href={href} aria-label={label} className={`flex min-w-14 flex-col items-center gap-1 rounded-2xl px-2 py-1.5 text-xs ${active ? "text-accent" : "text-muted"}`}><Icon size={21} strokeWidth={active ? 2.5 : 2} /><span>{label}</span></Link>;
          })}
        </div>
      </nav>
      <button type="button" onClick={toggleLanguage} aria-label="Change interface language" className="fixed right-4 top-4 z-30 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-bold text-muted shadow-sm">{language.toUpperCase()}</button>
    </div>
  );
}
