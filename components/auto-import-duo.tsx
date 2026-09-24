"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/language-provider";

const FLAG = "wordnest-duo-import-v1";

export function AutoImportDuo() {
  const router = useRouter();
  const { language } = useLanguage();
  const [status, setStatus] = useState<"idle" | "running" | "done" | "error">("idle");
  const [detail, setDetail] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    if (typeof window === "undefined") return;
    if (window.localStorage.getItem(FLAG) === "done") return;
    started.current = true;
    setStatus("running");

    void (async () => {
      try {
        const response = await fetch("/api/cards/bulk-import", { method: "POST" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Import failed");
        window.localStorage.setItem(FLAG, "done");
        if (!data.inserted) {
          setStatus("idle");
          return;
        }
        setStatus("done");
        setDetail(
          language === "tr"
            ? `${data.inserted} kart eklendi${data.skipped ? ` (${data.skipped} zaten vardı)` : ""}.`
            : `${data.inserted} cards added${data.skipped ? ` (${data.skipped} already there)` : ""}.`,
        );
        router.refresh();
      } catch (error) {
        started.current = false;
        setStatus("error");
        setDetail(error instanceof Error ? error.message : "Import failed");
      }
    })();
  }, [language, router]);

  if (status === "idle") return null;

  if (status === "running") {
    return (
      <div className="mb-3 rounded-[14px] bg-white px-4 py-3 text-center text-sm text-muted shadow-soft">
        {language === "tr" ? "DuoCards listesi yükleniyor…" : "Importing DuoCards list…"}
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="mb-3 rounded-[14px] bg-red-50 px-4 py-3 text-center text-sm text-red-700 shadow-soft">
        {detail}
        <button
          type="button"
          className="ml-2 underline"
          onClick={() => {
            window.localStorage.removeItem(FLAG);
            started.current = false;
            setStatus("idle");
            setDetail("");
            window.location.reload();
          }}
        >
          {language === "tr" ? "Tekrar dene" : "Retry"}
        </button>
      </div>
    );
  }

  return (
    <div className="mb-3 rounded-[14px] bg-[#E8F5E9] px-4 py-3 text-center text-sm text-[#2E7D32] shadow-soft">
      {detail}
    </div>
  );
}
