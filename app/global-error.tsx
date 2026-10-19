"use client";

import { useEffect } from "react";

const RELOAD_KEY = "cyllene-global-err-reload";

/**
 * Root crash screen. Never leave users on Next's ugly "Application error" page —
 * one silent reload recovers deploy skew / flaky chunk loads.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    void error;
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) || "0");
      if (Date.now() - last < 12_000) return;
      // Always try once — a manual refresh already fixed this for users.
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
      const url = new URL(window.location.href);
      url.searchParams.set("_r", String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          background: "#F5F7FA",
          color: "#607080",
          fontFamily: "system-ui, sans-serif",
          textAlign: "center",
          padding: "1.5rem",
        }}
      >
        <div>
          <p style={{ margin: 0, fontWeight: 600, fontSize: 15 }}>Yenileniyor…</p>
          <button
            type="button"
            onClick={() => {
              try {
                reset();
              } catch {
                window.location.reload();
              }
            }}
            style={{
              marginTop: 16,
              border: 0,
              borderRadius: 999,
              background: "#1565C0",
              color: "#fff",
              fontWeight: 700,
              fontSize: 14,
              padding: "12px 22px",
            }}
          >
            Tekrar dene
          </button>
        </div>
      </body>
    </html>
  );
}
