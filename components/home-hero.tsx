type HomeHeroProps = {
  learned: number;
  total: number;
  streak: number;
  message: string;
};

export function HomeHero({ learned, total, streak, message }: HomeHeroProps) {
  const goal = Math.max(total, 1);
  const progress = Math.min(1, learned / goal);
  const circumference = 2 * Math.PI * 36;
  const offset = circumference * (1 - progress);
  const hot = streak > 0;

  return (
    <div className="relative overflow-hidden rounded-[20px] bg-gradient-to-b from-[#d8efe8] via-[#c5e4d8] to-[#b7dccf] px-3 pb-4 pt-3">
      <div className="absolute left-3 top-3 z-10 max-w-[58%] rounded-2xl bg-white/95 px-3 py-2 text-[13px] font-medium leading-snug text-[#444] shadow-sm">
        {message}
      </div>

      <div className="relative mx-auto mt-8 h-44 w-full max-w-sm">
        <svg viewBox="0 0 360 180" className="h-full w-full" aria-hidden>
          <ellipse cx="180" cy="168" rx="150" ry="12" fill="#9bcbb8" opacity="0.5" />
          <path d="M20 140 Q60 80 110 95 Q140 50 180 70 Q230 40 280 90 Q320 70 350 120 L350 170 L20 170 Z" fill="#7eb89a" />
          <path d="M40 150 Q90 100 130 120 Q160 85 200 105 Q250 75 300 130 L300 170 L40 170 Z" fill="#6aa888" />
          <path d="M55 130 Q80 70 115 95 L115 155 Q85 145 55 155 Z" fill="#5a4a3a" />
          <ellipse cx="95" cy="95" rx="28" ry="22" fill="#4a3a2c" />
          <circle cx="70" cy="125" r="14" fill="#F4A460" />
          <ellipse cx="70" cy="132" rx="16" ry="8" fill="#E89550" />
          <circle cx="66" cy="122" r="2" fill="#333" />
          <circle cx="74" cy="122" r="2" fill="#333" />
          <path d="M64 128 Q70 132 76 128" stroke="#333" strokeWidth="1.2" fill="none" />
          <circle cx="250" cy="115" r="18" fill="#FF8A65" />
          <ellipse cx="250" cy="125" rx="20" ry="10" fill="#FF7043" />
          <circle cx="244" cy="112" r="2.5" fill="#333" />
          <circle cx="256" cy="112" r="2.5" fill="#333" />
          <circle cx="200" cy="130" r="8" fill="#66BB6A" />
          <ellipse cx="200" cy="136" rx="10" ry="5" fill="#43A047" />
          <line x1="140" y1="100" x2="220" y2="95" stroke="#8B6914" strokeWidth="3" />
          <path d="M155 100 Q180 120 205 95" fill="#FFCC80" opacity="0.85" />
          <circle cx="180" cy="108" r="6" fill="#FF9800" />
          <circle cx="176" cy="104" r="3" fill="#FFEB3B" />
        </svg>

        <div className="absolute left-1/2 top-[42%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
          <div className="relative flex h-[84px] w-[84px] items-center justify-center">
            <svg className="absolute inset-0 -rotate-90" viewBox="0 0 84 84">
              <circle cx="42" cy="42" r="36" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="6" />
              <circle
                cx="42"
                cy="42"
                r="36"
                fill="none"
                stroke="#FF9800"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
              />
            </svg>
            <div className="z-10 flex flex-col items-center">
              <span className="text-lg leading-none" aria-hidden>🔥</span>
              <span className="mt-0.5 text-[11px] font-bold text-[#444]">{learned} / {goal}</span>
            </div>
          </div>
        </div>

        {/* Streak days — lit when goal progress or streak exists */}
        <div
          className={`absolute right-4 top-2 flex h-9 min-w-9 items-center justify-center gap-0.5 rounded-full px-2 text-sm font-bold shadow-sm ${
            hot
              ? "bg-[#FFCC80] text-[#E65100] shadow-[0_0_14px_rgba(255,152,0,0.4)]"
              : learned > 0
                ? "bg-[#FFE0B2] text-[#E65100]"
                : "bg-[#ECEFF1] text-[#90A4AE]"
          }`}
          title="Streak"
        >
          <span
            className={`text-base leading-none ${hot ? "streak-flame-live" : ""}`}
            aria-hidden
          >
            {hot || learned > 0 ? "🔥" : "🧊"}
          </span>
          <span>{streak}</span>
        </div>
      </div>
    </div>
  );
}
