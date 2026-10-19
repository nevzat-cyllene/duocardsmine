"use client";

import { useEffect, useState } from "react";

declare global {
  interface Window {
    __cylleneAppAlive?: boolean;
    __cylleneHideColdPaint?: () => void;
  }
}

/**
 * SSR + first paint cover. Unmount only through React state —
 * never document.remove() (that caused insertBefore NotFoundError / "Application error").
 */
export function ColdPaint() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const hide = () => setVisible(false);
    window.__cylleneAppAlive = true;
    window.__cylleneHideColdPaint = hide;
    // React is up — drop the cover on the next frame.
    const raf = window.requestAnimationFrame(() => hide());
    try {
      sessionStorage.removeItem("cyllene-cold-reload");
    } catch {
      /* ignore */
    }
    return () => {
      window.cancelAnimationFrame(raf);
      if (window.__cylleneHideColdPaint === hide) {
        window.__cylleneHideColdPaint = undefined;
      }
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      id="cold-paint"
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100000,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "0.65rem",
        background: "#F5F7FA",
        transition: "opacity 0.28s ease, visibility 0.28s ease",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/cyllene-tech-wordmark.png"
        alt=""
        width={148}
        height={67}
        style={{ width: "min(42vw, 148px)", height: "auto" }}
        decoding="async"
        fetchPriority="high"
      />
      <span
        style={{
          width: "2.4rem",
          height: "2px",
          borderRadius: 999,
          background: "linear-gradient(90deg, transparent, #1565C0, transparent)",
        }}
      />
    </div>
  );
}
