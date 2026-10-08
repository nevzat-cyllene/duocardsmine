"use client";

import {
  ICON_EMOJI,
  resolveIconKey,
  resolveIconPalette,
} from "@/lib/card-icon";

const SIZE = {
  front: { box: "mx-auto h-[148px] w-[148px] rounded-[22px]", emoji: "text-[72px] leading-none" },
  back: { box: "mx-auto h-[116px] w-[116px] rounded-[22px]", emoji: "text-[56px] leading-none" },
  thumb: { box: "h-full w-full rounded-full", emoji: "text-[20px] leading-none" },
} as const;

/**
 * Roleplay-style word face: meaning-matched emoji on a soft thematic wash.
 * Same resolveIconKey algorithm — only the paint layer is emoji (not Lucide strokes).
 */
export function CardFaceIcon({
  iconKey,
  target,
  meaningHint,
  partOfSpeech,
  size = "front",
  className = "",
}: {
  iconKey?: string | null;
  target?: string | null;
  meaningHint?: string | null;
  partOfSpeech?: string | null;
  size?: keyof typeof SIZE;
  className?: string;
}) {
  const key = resolveIconKey(iconKey, target, meaningHint);
  const palette = resolveIconPalette(key, partOfSpeech);
  const emoji = ICON_EMOJI[key] || "❓";
  const spec = SIZE[size];

  return (
    <div
      className={`flex shrink-0 items-center justify-center ${spec.box} ${className}`}
      style={{ backgroundColor: palette.bg }}
      aria-hidden
    >
      <span className={`${spec.emoji} select-none`} style={{ filter: "saturate(1.05)" }}>
        {emoji}
      </span>
    </div>
  );
}
