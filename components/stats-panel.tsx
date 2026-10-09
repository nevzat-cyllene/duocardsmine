"use client";

import { useEffect, useMemo } from "react";
import { X } from "lucide-react";
import type { ActivityStats } from "@/lib/activity-stats";

function dayLabel(dayKey: string, isToday: boolean, language: "tr" | "en") {
  if (isToday) return language === "tr" ? "Bugün" : "Today";
  const [, month, day] = dayKey.split("-");
  return `${Number(month)}/${Number(day)}`;
}

function FlameBadge({ value }: { value: number }) {
  return (
    <span
      className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-gradient-to-b from-[#FF8A65] to-[#E53935] px-1.5 text-[13px] font-bold text-white shadow-[0_2px_8px_rgba(229,57,53,0.35)]"
      aria-hidden
    >
      {value}
    </span>
  );
}

function StreakSun({ value }: { value: number }) {
  return (
    <span
      className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full px-1.5 text-[13px] font-bold text-white shadow-sm ${
        value > 0
          ? "bg-gradient-to-b from-[#FFD54F] to-[#FFA000]"
          : "bg-gradient-to-b from-[#FFE082] to-[#FFB300] opacity-80"
      }`}
      aria-hidden
    >
      {value}
    </span>
  );
}

function cellDisplay(n: number) {
  return n > 0 ? String(n) : "–";
}

export function StatsPanel({
  open,
  onClose,
  stats,
  language,
}: {
  open: boolean;
  onClose: () => void;
  stats: ActivityStats;
  language: "tr" | "en";
}) {
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const cols = useMemo(
    () =>
      stats.days.map((day) => ({
        ...day,
        label: dayLabel(day.key, day.isToday, language),
      })),
    [stats.days, language],
  );

  if (!open) return null;

  const tr = language === "tr";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-[4.5rem]">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-[#1a2330]/35 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-label={tr ? "İstatistikler" : "Statistics"}
        className="relative z-10 w-full max-w-sm overflow-hidden rounded-[18px] bg-white shadow-[0_16px_48px_rgba(38,50,56,0.22)]"
      >
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-2.5 top-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full text-[#9AA3AD] transition active:scale-90"
        >
          <X size={18} strokeWidth={2} />
        </button>

        <div className="px-3.5 pb-4 pt-4">
          {/* Day headers + XP circles */}
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: `4.25rem repeat(${cols.length}, minmax(0, 1fr))` }}
          >
            <div />
            {cols.map((day) => (
              <div key={day.key} className="flex flex-col items-center gap-1.5">
                <p
                  className={`text-[11px] font-medium ${
                    day.isToday ? "text-[#555]" : "text-[#9AA3AD]"
                  }`}
                >
                  {day.label}
                </p>
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-bold ${
                    day.xp > 0
                      ? "bg-[#CFD8DC] text-[#455A64]"
                      : "bg-[#ECEFF1] text-[#90A4AE]"
                  }`}
                >
                  {day.xp}
                </div>
              </div>
            ))}

            {/* Added row */}
            <p className="flex items-center text-[12px] font-semibold text-[#43A047]">
              {tr ? "Eklenen:" : "Added:"}
            </p>
            {cols.map((day) => (
              <p
                key={`${day.key}-added`}
                className="text-center text-[13px] font-medium text-[#66BB6A]"
              >
                {cellDisplay(day.added)}
              </p>
            ))}

            {/* Checked row */}
            <p className="flex items-center text-[12px] font-semibold text-[#78909C]">
              {tr ? "Kontrol:" : "Checked:"}
            </p>
            {cols.map((day) => (
              <p
                key={`${day.key}-checked`}
                className="text-center text-[13px] font-medium text-[#78909C]"
              >
                {cellDisplay(day.checked)}
              </p>
            ))}
          </div>

          <div className="mt-4 space-y-2.5 border-t border-[#EEF2F6] pt-3.5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[14px] text-[#555]">
                {tr ? "Toplam XP:" : "Total XP:"}
              </p>
              <FlameBadge value={stats.totalXp} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[14px] text-[#555]">
                {tr ? "Günlük seri:" : "Current daily streak:"}
              </p>
              <StreakSun value={stats.streakDays} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
