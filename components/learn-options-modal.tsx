"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Filter,
  HelpCircle,
  Image as ImageIcon,
  LayoutGrid,
  RotateCcw,
  Volume2,
  X,
} from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import {
  type Accent,
  type CardFilter,
  type LearnOptions,
  readLearnOptions,
  writeLearnOptions,
} from "@/lib/learn-options";
import { KU_SPEAKER_OPTIONS } from "@/lib/ku-voices";
import { clearSpeechVoiceCache, speakText } from "@/lib/speech";
import { t } from "@/lib/i18n";

type LearnOptionsModalProps = {
  open: boolean;
  onClose: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onFilterChange: (filter: CardFilter) => void;
};

function Toggle({ on, onChange }: { on: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-[#00AEEF]" : "bg-[#D0D5DB]"}`}
    >
      <span
        className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition ${on ? "left-[22px]" : "left-0.5"}`}
      />
    </button>
  );
}

function StarBadge() {
  return (
    <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#26A69A] text-[11px] text-white shadow">
      ★
    </span>
  );
}

export function LearnOptionsModal({ open, onClose, canUndo, onUndo, onFilterChange }: LearnOptionsModalProps) {
  const { language, targetLanguage } = useLanguage();
  const [options, setOptions] = useState<LearnOptions>(readLearnOptions);
  const [accentOpen, setAccentOpen] = useState(false);
  const [voicesOpen, setVoicesOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setOptions(readLearnOptions());
  }, [open]);

  function patch(partial: Partial<LearnOptions>) {
    setOptions((current) => {
      const next = { ...current, ...partial };
      writeLearnOptions(next);
      if (partial.accent) clearSpeechVoiceCache();
      if (partial.filter) onFilterChange(next.filter);
      return next;
    });
  }

  if (!open) return null;

  const filters: Array<{ id: CardFilter; label: string }> = [
    { id: "all", label: t(language, "filterAll") },
    { id: "new", label: t(language, "filterNew") },
    { id: "learning", label: t(language, "filterLearning") },
    { id: "learned", label: t(language, "filterLearned") },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-5" onClick={onClose}>
      <div
        className="relative w-full max-w-[340px] overflow-hidden rounded-[18px] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative px-5 pb-2 pt-5 text-center">
          <h2 className="text-[20px] font-bold text-[#333]">{t(language, "options")}</h2>
          <button
            type="button"
            aria-label={t(language, "back")}
            onClick={onClose}
            className="absolute right-4 top-4 text-[#9AA3AD]"
          >
            <X size={22} strokeWidth={1.8} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 px-5 pb-4 pt-2">
          <button
            type="button"
            onClick={() => { setFilterOpen((value) => !value); setVoicesOpen(false); setHelpOpen(false); }}
            className="relative flex flex-col items-center gap-1.5 rounded-[14px] bg-[#F3F5F7] py-4 text-[#555]"
          >
            <StarBadge />
            <Filter size={26} strokeWidth={1.6} />
            <span className="text-[14px] font-medium">{t(language, "filter")}</span>
          </button>
          <button
            type="button"
            disabled={!canUndo}
            onClick={() => { onUndo(); onClose(); }}
            className="relative flex flex-col items-center gap-1.5 rounded-[14px] bg-[#F3F5F7] py-4 text-[#555] disabled:opacity-40"
          >
            <StarBadge />
            <RotateCcw size={26} strokeWidth={1.6} />
            <span className="text-[14px] font-medium">{t(language, "undo")}</span>
          </button>
        </div>

        {filterOpen && (
          <div className="mx-5 mb-3 grid grid-cols-2 gap-2">
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => { patch({ filter: item.id }); setFilterOpen(false); }}
                className={`rounded-xl px-3 py-2.5 text-sm font-medium ${
                  options.filter === item.id ? "bg-[#00AEEF] text-white" : "bg-[#F3F5F7] text-[#555]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        <div className="divide-y divide-[#EEF1F4] border-t border-[#EEF1F4]">
          <Row
            icon={<Volume2 size={22} strokeWidth={1.6} className="text-[#6B7280]" />}
            label={t(language, "sound")}
            right={<Toggle on={options.sound} onChange={(value) => patch({ sound: value })} />}
          />

          <button
            type="button"
            className="flex w-full items-center gap-3 px-5 py-3.5 text-left"
            onClick={() => { setVoicesOpen((value) => !value); setFilterOpen(false); setHelpOpen(false); }}
          >
            <span className="relative flex h-8 w-8 items-center justify-center text-[#6B7280]">
              <span className="text-lg">🗣️</span>
              <StarBadge />
            </span>
            <span className="flex-1 text-[16px] text-[#333]">{t(language, "voices")}</span>
          </button>
          {voicesOpen && (
            <div className="space-y-1 bg-[#FAFBFC] px-5 py-2">
              {targetLanguage === "ku" ? (
                <>
                  <p className="px-2 pt-1 text-[12px] font-semibold text-[#333]">
                    {t(language, "kuVoiceTitle")}
                  </p>
                  <p className="px-2 pb-1 text-[11px] leading-4 text-[#9AA3AD]">
                    {t(language, "kuVoiceHint")}
                  </p>
                  {KU_SPEAKER_OPTIONS.map((voice) => (
                    <button
                      key={voice.id}
                      type="button"
                      onClick={() => {
                        patch({ kuSpeaker: voice.id });
                        speakText(voice.sample, { force: true, lang: "ku" });
                      }}
                      className={`block w-full rounded-lg px-2 py-2 text-left text-[13px] hover:bg-white ${
                        options.kuSpeaker === voice.id
                          ? "bg-white font-semibold text-[#0288D1] ring-1 ring-[#B3E5FC]"
                          : "text-[#555]"
                      }`}
                    >
                      {voice.label[language] || voice.label.en}
                      <span className="mt-0.5 block text-[11px] font-normal text-[#9AA3AD]">
                        {t(language, "tapToPreview")} · {voice.id}
                      </span>
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      speakText(
                        options.accent === "UK"
                          ? "Hello, this is Ryan."
                          : "Hello, this is Andrew.",
                        { force: true },
                      );
                    }}
                    className="block w-full rounded-lg px-2 py-2 text-left text-[13px] text-[#555] hover:bg-white"
                  >
                    {options.accent === "UK" ? "Ryan (UK, neural)" : "Andrew (US, neural)"}
                    <span className="mt-0.5 block text-[11px] text-[#9AA3AD]">
                      {t(language, "tapToPreview")}
                    </span>
                  </button>
                  <p className="px-2 pb-1 text-[11px] leading-4 text-[#9AA3AD]">
                    {t(language, "cardAudioNeuralHint")}
                  </p>
                </>
              )}
              <label className="mt-2 flex items-center justify-between py-2 text-[13px] text-[#555]">
                <span>{t(language, "slowAudio")}</span>
                <Toggle on={options.slowAudio} onChange={(value) => patch({ slowAudio: value })} />
              </label>
            </div>
          )}

          <div className="flex items-center gap-3 px-5 py-3.5">
            <span className="flex h-8 w-8 items-center justify-center rounded bg-[#F3F5F7] text-[11px] font-bold tracking-wide text-[#6B7280]">IPA</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[16px] text-[#333]">{t(language, "pronunciation")}</span>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAccentOpen((value) => !value)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#E3F2FD] px-2.5 py-0.5 text-[12px] font-semibold text-[#0288D1]"
                  >
                    {options.accent}
                    <span className="text-[10px]">▼</span>
                  </button>
                  {accentOpen && (
                    <div className="absolute left-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-lg">
                      {(["US", "UK"] as Accent[]).map((accent) => (
                        <button
                          key={accent}
                          type="button"
                          onClick={() => {
                            patch({ accent });
                            setAccentOpen(false);
                            clearSpeechVoiceCache();
                            speakText(accent === "US" ? "American English" : "British English", { force: true });
                          }}
                          className={`block w-full px-4 py-2 text-left text-sm ${
                            options.accent === accent ? "bg-[#E3F2FD] font-semibold text-[#0288D1]" : "text-[#555]"
                          }`}
                        >
                          {accent === "US" ? "USA" : "UK"}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <Toggle on={options.showPronunciation} onChange={(value) => patch({ showPronunciation: value })} />
          </div>

          <Row
            icon={<ImageIcon size={22} strokeWidth={1.6} className="text-[#6B7280]" />}
            label={t(language, "images")}
            right={<Toggle on={options.showImages} onChange={(value) => patch({ showImages: value })} />}
          />

          <Link
            href="/practice"
            onClick={onClose}
            className="flex items-center gap-3 px-5 py-3.5 text-[#333]"
          >
            <LayoutGrid size={22} strokeWidth={1.6} className="text-[#6B7280]" />
            <span className="text-[16px]">{t(language, "exercises")}</span>
          </Link>

          <button
            type="button"
            onClick={() => { setHelpOpen((value) => !value); setFilterOpen(false); setVoicesOpen(false); }}
            className="flex w-full items-center gap-3 px-5 py-3.5 text-left text-[#333]"
          >
            <HelpCircle size={22} strokeWidth={1.6} className="text-[#6B7280]" />
            <span className="text-[16px]">{t(language, "help")}</span>
          </button>
          {helpOpen && (
            <div className="bg-[#FAFBFC] px-5 py-3 text-[13px] leading-5 text-[#666]">
              {t(language, "learnHelpSwipe")}
            </div>
          )}
        </div>
        <div className="h-3" />
      </div>
    </div>
  );
}

function Row({ icon, label, right }: { icon: ReactNode; label: string; right: ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-5 py-3.5">
      <span className="flex h-8 w-8 items-center justify-center">{icon}</span>
      <span className="flex-1 text-[16px] text-[#333]">{label}</span>
      {right}
    </div>
  );
}
