"use client";

import Link from "next/link";
import { ReactNode, useEffect, useRef } from "react";
import { ArrowLeft, Settings } from "lucide-react";

/**
 * Full-viewport practice chat: sticky header + sticky composer, messages scroll in between.
 * Avoids messages sliding under the input when the thread grows.
 */
export function PracticeChatShell({
  title,
  badge,
  children,
  footer,
  autoScrollKey,
  footerClassName = "",
}: {
  title: string;
  badge: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Change this (e.g. bubble count / loading) to scroll to latest message. */
  autoScrollKey?: string | number;
  /** Override footer chrome (e.g. transparent SPEAK mic dock). */
  footerClassName?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [autoScrollKey]);

  return (
    <div
      className="fixed inset-0 z-30 mx-auto flex w-full max-w-lg flex-col bg-[#F5F7FA]"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <header className="z-10 flex shrink-0 items-center justify-between border-b border-[#E8EEF5] bg-white px-3 py-3 shadow-sm">
        <Link href="/practice" aria-label="Geri" className="text-[#555]">
          <ArrowLeft size={22} />
        </Link>
        <div className="flex items-center gap-2">
          {badge}
          <h1 className="text-[17px] font-bold tracking-wide text-[#2F343A]">{title}</h1>
        </div>
        <button type="button" aria-label="Settings" className="text-[#555]">
          <Settings size={20} strokeWidth={1.7} />
        </button>
      </header>

      <div
        ref={scrollerRef}
        className="scrollbar-none min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-3"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        {children}
        <div className="h-2 shrink-0" aria-hidden />
      </div>

      {footer ? (
        <div
          className={
            footerClassName ||
            "z-10 shrink-0 border-t border-[#E8EEF5] bg-white pb-[max(0.5rem,env(safe-area-inset-bottom))]"
          }
        >
          {footer}
        </div>
      ) : null}
    </div>
  );
}
