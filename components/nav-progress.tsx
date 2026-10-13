"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { isMainTabPath } from "@/lib/main-tab-routes";

/**
 * Thin top progress — starts on internal link clicks, finishes on route settle.
 * Keeps previous page visible (no white loading swap).
 */
export function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [phase, setPhase] = useState<"idle" | "run" | "done">("idle");
  const hideTimer = useRef(0);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      if (anchor.target && anchor.target !== "_self") return;
      try {
        const url = new URL(href, window.location.href);
        if (url.origin !== window.location.origin) return;
        if (url.pathname === window.location.pathname && url.search === window.location.search) return;
        // Bottom-nav tabs stay mounted — no top progress flash between them.
        if (isMainTabPath(url.pathname) && isMainTabPath(window.location.pathname)) return;
      } catch {
        return;
      }
      window.clearTimeout(hideTimer.current);
      setPhase("run");
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (phase === "idle") return;
    setPhase("done");
    hideTimer.current = window.setTimeout(() => setPhase("idle"), 220);
    return () => window.clearTimeout(hideTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search]);

  if (phase === "idle") return null;

  return (
    <div
      className={`nav-progress ${phase === "done" ? "nav-progress-done" : "nav-progress-run"}`}
      aria-hidden
    />
  );
}
