"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, X } from "lucide-react";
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
      className="fixed inset-0 z-[70] flex items-end justify-center bg-[#0F172A]/45 px-3 pb-4 pt-8 backdrop-blur-[2px] sm:items-center sm:px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t(language, "supportTitle")}
    >
      <div
        className="relative w-full max-w-[400px] overflow-hidden rounded-[24px] bg-white shadow-[0_28px_80px_rgba(15,23,42,0.28)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative border-b border-[#F1F5F9] px-5 pb-4 pt-5">
          <button
            type="button"
            aria-label={t(language, "back")}
            onClick={onClose}
            className="absolute right-3 top-3 rounded-full p-2 text-[#94A3B8] transition hover:bg-[#F8FAFC]"
          >
            <X size={18} strokeWidth={1.8} />
          </button>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-[#1565C0]">
            {t(language, "supportEyebrow")}
          </p>
          <h2 className="mt-1.5 text-[22px] font-semibold tracking-tight text-[#0F172A]">
            {t(language, "supportTitle")}
          </h2>
          <p className="mt-1.5 max-w-[34ch] text-[13px] leading-5 text-[#64748B]">
            {t(language, "supportSubtitle")}
          </p>
        </div>

        {sent ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#047857]">
              <CheckCircle2 size={28} strokeWidth={1.7} />
            </div>
            <p className="text-[17px] font-semibold text-[#0F172A]">{t(language, "supportSentTitle")}</p>
            <p className="max-w-[30ch] text-[13px] leading-5 text-[#64748B]">
              {t(language, "supportSentBody")}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 inline-flex h-11 items-center justify-center rounded-2xl bg-[#1565C0] px-6 text-[14px] font-semibold text-white"
            >
              {t(language, "supportClose")}
            </button>
          </div>
        ) : (
          <form onSubmit={onForm} className="space-y-4 px-5 py-4">
            {word ? (
              <div className="rounded-2xl bg-[#F8FAFC] px-3.5 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#94A3B8]">
                  {t(language, "supportAboutWord")}
                </p>
                <p className="mt-0.5 text-[15px] font-medium text-[#0F172A]">{word}</p>
                {definition ? (
                  <p className="mt-1 line-clamp-3 text-[12px] leading-4 text-[#64748B]">{definition}</p>
                ) : null}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              {kinds.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setKind(item.id)}
                  className={`rounded-xl border px-3 py-2.5 text-left text-[12px] font-semibold transition ${
                    kind === item.id
                      ? "border-[#1565C0] bg-[#E8F1FB] text-[#0B4F8A]"
                      : "border-[#E2E8F0] bg-white text-[#475569]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <label className="block">
              <span className="text-[12px] font-medium text-[#64748B]">{t(language, "supportMessage")}</span>
              <textarea
                required
                minLength={8}
                rows={5}
                value={message}
                disabled={loading}
                onChange={(event) => setMessage(event.target.value)}
                placeholder={t(language, "supportPlaceholder")}
                className="mt-1.5 w-full resize-none rounded-2xl border border-[#E2E8F0] bg-white px-3.5 py-3 text-[14px] leading-5 text-[#0F172A] outline-none transition focus:border-[#1565C0] focus:ring-2 focus:ring-[#1565C0]/20 disabled:opacity-60"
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
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1565C0] text-[14px] font-semibold text-white transition active:scale-[0.99] disabled:cursor-wait disabled:opacity-70"
            >
              {loading ? <Loader2 size={18} className="animate-spin" /> : null}
              {loading ? t(language, "supportSending") : t(language, "supportSubmit")}
            </button>
            <p className="pb-1 text-center text-[11px] leading-4 text-[#94A3B8]">
              {t(language, "supportFootnote")}
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
