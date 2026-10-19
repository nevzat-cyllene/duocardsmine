"use client";

import { useEffect } from "react";

const RELOAD_KEY = "cyllene-app-err-reload";

export default function AppError({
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
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
      const url = new URL(window.location.href);
      url.searchParams.set("_r", String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      /* fall through to UI */
    }
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-sm font-semibold text-[#334155]">Yenileniyor…</p>
      <button type="button" className="duo-btn" onClick={() => reset()}>
        Tekrar dene
      </button>
    </div>
  );
}
