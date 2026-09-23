"use client";

import Link from "next/link";
import { BookOpen, Brain, Home, Library, Plus, UserRound } from "lucide-react";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "Ana sayfa", icon: Home },
  { href: "/learn", label: "Öğren", icon: Brain },
  { href: "/library", label: "Kütüphane", icon: Library },
  { href: "/practice", label: "Pratik", icon: BookOpen },
  { href: "/profile", label: "Profil", icon: UserRound },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="min-h-screen bg-background pb-24">
      <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-5 sm:px-6">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md">
        <div className="mx-auto flex max-w-xl items-center justify-between">
          {items.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return <Link key={href} href={href} aria-label={label} className={`flex min-w-14 flex-col items-center gap-1 rounded-2xl px-2 py-1.5 text-xs ${active ? "text-accent" : "text-muted"}`}><Icon size={21} strokeWidth={active ? 2.5 : 2} /><span>{label}</span></Link>;
          })}
        </div>
      </nav>
      <Link href="/cards/new" aria-label="Yeni kelime ekle" className="fixed bottom-20 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-white shadow-lg transition hover:scale-105"><Plus size={25} /></Link>
    </div>
  );
}
