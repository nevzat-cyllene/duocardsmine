"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { DAILY_FIRE_GOAL } from "@/lib/streak";
import { FREE_TO_LEARN_LIMIT } from "@/lib/plan-limits";

type StreakFlameBadgeProps = {
  streakDays: number;
  todayFires: number;
  dailyGoal?: number;
  language: "tr" | "en";
  plan?: "FREE" | "PREMIUM";
  toLearnCount?: number;
};

/**
 * DuoCards-style flame: cold ice when idle, lit when you earned fires today
 * or hold a streak; tap for meaning + free-plan tip.
 */
export function StreakFlameBadge({
  streakDays,
  todayFires,
  dailyGoal = DAILY_FIRE_GOAL,
  language,
  plan = "FREE",
  toLearnCount,
}: StreakFlameBadgeProps) {
  const [open, setOpen] = useState(false);
  const goal = Math.max(1, dailyGoal);
  const progress = Math.min(1, todayFires / goal);
  const active = todayFires > 0 || streakDays > 0;
  const goalMet = todayFires >= goal;
  const tr = language === "tr";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={tr ? "Günlük streak" : "Daily streak"}
        title={tr ? "Günlük streak" : "Daily streak"}
        className={`relative flex items-center gap-1 rounded-full px-2.5 py-1 text-[15px] font-bold transition active:scale-95 ${
          goalMet
            ? "bg-[#FFCC80] text-[#E65100] shadow-[0_0_16px_rgba(255,152,0,0.45)]"
            : active
              ? "bg-[#FFE0B2] text-[#E65100]"
              : "bg-[#ECEFF1] text-[#90A4AE]"
        }`}
      >
        <span
          className={`text-base leading-none ${goalMet ? "streak-flame-live" : ""}`}
          aria-hidden
        >
          {active ? "🔥" : "🧊"}
        </span>
        <span>{streakDays}</span>
        {/* Tiny daily progress pip */}
        <span
          className="absolute -bottom-0.5 left-2 right-2 h-[3px] overflow-hidden rounded-full bg-black/10"
          aria-hidden
        >
          <span
            className={`block h-full rounded-full ${active ? "bg-[#FF9800]" : "bg-[#B0BEC5]"}`}
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </span>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-3 sm:items-center"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal
            className="w-full max-w-sm overflow-hidden rounded-[22px] bg-white shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative bg-gradient-to-b from-[#FFF3E0] to-white px-5 pb-5 pt-4">
              <button
                type="button"
                aria-label="Close"
                onClick={() => setOpen(false)}
                className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-[#9AA3AD]"
              >
                <X size={18} />
              </button>
              <div className="flex flex-col items-center pt-2">
                <span className={`text-5xl ${goalMet ? "streak-flame-live" : ""}`} aria-hidden>
                  {active ? "🔥" : "🧊"}
                </span>
                <p className="mt-2 text-[28px] font-bold text-[#E65100]">{streakDays}</p>
                <p className="text-[14px] font-semibold text-[#555]">
                  {tr ? "günlük streak" : "day streak"}
                </p>
              </div>

              <div className="mt-5 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-[#FFE0B2]">
                <div className="flex items-center justify-between text-[13px] font-semibold text-[#555]">
                  <span>{tr ? "Bugünkü ateş" : "Today's fires"}</span>
                  <span className="text-[#E65100]">
                    {todayFires} / {goal}
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#FFF3E0]">
                  <div
                    className="h-full rounded-full bg-[#FF9800] transition-all"
                    style={{ width: `${Math.round(progress * 100)}%` }}
                  />
                </div>
                <p className="mt-2 text-[12px] leading-5 text-[#9AA3AD]">
                  {goalMet
                    ? tr
                      ? "Bugünkü hedefini tamamladın — streak güvende!"
                      : "Daily goal done — streak is safe!"
                    : tr
                      ? `Streak’i korumak için bugün ${goal} kart gözden geçir.`
                      : `Review ${goal} cards today to keep your streak.`}
                </p>
              </div>

              {plan === "FREE" ? (
                <div className="mt-3 rounded-2xl bg-[#F5F7FA] px-4 py-3 text-[12px] leading-5 text-[#555]">
                  <p className="font-semibold text-[#333]">
                    {tr ? "Ücretsiz plan" : "Free plan"}
                  </p>
                  <p className="mt-1">
                    {tr
                      ? `Toplam kart sınırsız. Aynı anda “Öğren”de en fazla ${FREE_TO_LEARN_LIMIT} kart (şimdi ${
                          typeof toLearnCount === "number" ? toLearnCount : "—"
                        }/${FREE_TO_LEARN_LIMIT}). Pratik’e geçince yeniden ekleyebilirsin. Premium’da limit yok.`
                      : `Unlimited total cards. At most ${FREE_TO_LEARN_LIMIT} in To Learn at once (now ${
                          typeof toLearnCount === "number" ? toLearnCount : "—"
                        }/${FREE_TO_LEARN_LIMIT}). Move them to Practiced to add more. Premium is unlimited.`}
                  </p>
                </div>
              ) : (
                <div className="mt-3 rounded-2xl bg-[#E8F5E9] px-4 py-3 text-[12px] leading-5 text-[#2E7D32]">
                  <p className="font-semibold">{tr ? "Premium — sınırsız" : "Premium — unlimited"}</p>
                  <p className="mt-1 text-[#388E3C]">
                    {tr
                      ? "Kart limiti yok. Ateş ve streak aynı şekilde ilerler."
                      : "No card limits. Fires and streak still track your daily practice."}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
