"use client";

import Link from "next/link";
import { ReactNode } from "react";
import { ArrowLeft, Settings } from "lucide-react";

export function PracticeChatShell({
  title,
  badge,
  children,
  footer,
}: {
  title: string;
  badge: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-[80vh] max-w-md flex-col">
      <header className="-mx-3 mb-3 flex items-center justify-between bg-white px-3 py-3 shadow-sm">
        <Link href="/practice" aria-label="Geri" className="text-[#555]"><ArrowLeft size={22} /></Link>
        <div className="flex items-center gap-2">
          {badge}
          <h1 className="text-[18px] font-bold tracking-wide text-[#333]">{title}</h1>
        </div>
        <button type="button" aria-label="Settings" className="text-[#555]"><Settings size={20} strokeWidth={1.7} /></button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto pb-3">{children}</div>
      {footer}
    </div>
  );
}
