"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Send, X } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";
import type { SupportKind } from "@/lib/support";

type SupportSheetProps = {
  open: boolean;
  onClose: () => void;
  defaultKind?: SupportKind;
  word?: string;
  definition?: string;
};

export function SupportSheet({
  open,
  onClose,
  defaultKind = "suggestion",
  word = "",
  definition = "",
}: SupportSheetProps) {
  const { language, nativeLanguage, targetLanguage } = useLanguage();
  const [kind, setKind] = useState<SupportKind>(defaultKind);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const kinds = useMemo(
    () =>
      [
        { id: "wrong_definition" as const, label: t(language, "supportKindWrong") },
        { id: "complaint" as const, label: t(language, "supportKindComplaint") },
        { id: "suggestion" as const, label: t(language, "supportKindSuggestion") },
        { id: "request" as const, label: t(language, "supportKindRequest") },
      ] as const,
    [language],
  );

  useEffect(() => {
    if (!open) return;
    setKind(defaultKind);
    setMessage("");
    setError("");
    setSent(false);
    setLoading(false);
  }, [open, defaultKind, word]);

  if (!open) return null;

  async function onForm(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          message: message.trim(),
          word,
          definition,
          uiLanguage: language,
          nativeLanguage,
          studyLanguage: targetLanguage,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || t(language, "supportSendFailed"));
      setSent(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t(language, "supportSendFailed"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#0B1220]/50 px-4 pb-5 pt-10 sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t(language, "supportTitle")}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-[22px] bg-white shadow-[0_24px_70px_rgba(11,18,32,0.28)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="border-b border-[#EEF1F4] px-5 pb-4 pt-5">
          <button
            type="button"
            aria-label={t(language, "back")}
            onClick={onClose}
            className="absolute right-3 top-3 rounded-full p-1.5 text-[#9AA3AD] hover:bg-slate-100"
          >
            <X size={18} strokeWidth={1.8} />
          </button>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-[#1565C0]">
            {t(language, "supportEyebrow")}
          </p>
          <h2 className="mt-1 text-[20px] font-semibold tracking-tight text-[#1A1A1A]">
            {t(language, "supportTitle")}
          </h2>
          <p className="mt-1.5 text-[13px] leading-5 text-[#6B7280]">
            {t(language, "supportSubtitle")}
          </p>
        </div>

        {sent ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E8F5E9] text-[#2E7D32]">
              <CheckCircle2 size={28} strokeWidth={1.7} />
            </div>
            <p className="text-[17px] font-semibold text-[#1A1A1A]">{t(language, "supportSentTitle")}</p>
            <p className="text-[13px] leading-5 text-[#6B7280]">{t(language, "supportSentBody")}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 rounded-2xl bg-[#1A2332] px-5 py-3 text-[14px] font-semibold text-white"
            >
              {t(language, "supportClose")}
            </button>
          </div>
        ) : (
          <form onSubmit={onForm} className="space-y-4 px-5 py-4">
            {word ? (
              <div className="rounded-2xl bg-[#F5F7FA] px-3.5 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9AA3AD]">
                  {t(language, "supportAboutWord")}
                </p>
                <p className="mt-0.5 text-[15px] font-medium text-[#1A1A1A]">{word}</p>
                {definition ? (
                  <p className="mt-1 line-clamp-3 text-[12px] leading-4 text-[#6B7280]">{definition}</p>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              {kinds.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setKind(item.id)}
                  className={`rounded-full px-3 py-1.5 text-[12px] font-semibold transition ${
                    kind === item.id
                      ? "bg-[#1A2332] text-white"
                      : "bg-[#F3F5F7] text-[#555]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <label className="block">
              <span className="text-[12px] font-medium text-[#6B7280]">{t(language, "supportMessage")}</span>
              <textarea
                required
                minLength={8}
                rows={5}
                value={message}
                disabled={loading}
                onChange={(event) => setMessage(event.target.value)}
                placeholder={t(language, "supportPlaceholder")}
                className="mt-1.5 w-full resize-none rounded-2xl border border-[#E5E9EF] bg-[#FCFCFD] px-3.5 py-3 text-[14px] leading-5 text-[#1A1A1A] outline-none ring-[#1565C0] transition focus:ring-2 disabled:opacity-60"
              />
            </label>

            {error ? (
              <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-700">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={loading || message.trim().length < 8}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1A2332] px-4 py-3.5 text-[14px] font-semibold text-white transition active:scale-[0.99] disabled:cursor-wait disabled:opacity-70"
            >
              {loading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} strokeWidth={1.8} />}
              {loading ? t(language, "supportSending") : t(language, "supportSubmit")}
            </button>
            <p className="pb-2 text-center text-[11px] leading-4 text-[#9AA3AD]">
              {t(language, "supportFootnote")}
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
