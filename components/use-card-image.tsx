"use client";

import { useEffect, useState } from "react";
import { CardFaceIcon } from "@/components/card-face-icon";
import {
  cardImageFallback,
  cardImageUrl,
  isGenericCardImage,
  isJunkImage,
  resolveCardImage,
} from "@/lib/card-image";

function isUsableStored(url: string | null | undefined) {
  if (!url || isJunkImage(url) || isGenericCardImage(url)) return false;
  // Old direct Pollinations links without key → 402; ignore, regenerate via our proxy.
  if (/pollinations\.ai/i.test(url) && !/[?&]key=/.test(url)) return false;
  return true;
}

/**
 * WordUp / DuoCards style:
 * - Prefer a saved illustration URL (our /api/card-image proxy).
 * - Else use AI mnemonic imageScene, or the learner gloss/meaning (so KU "mışk" → mouse).
 * - Never invent an image from a bare non-English headword alone.
 */
export function useCardImage(
  target: string,
  stored?: string | null,
  scene?: string | null,
  meaningHint?: string | null,
) {
  const safeStored = isUsableStored(stored) ? stored! : "";

  const [src, setSrc] = useState(() => {
    if (safeStored) return safeStored;
    if (target.trim()) return cardImageUrl(target, 512, scene || undefined, meaningHint || undefined);
    return cardImageFallback();
  });

  useEffect(() => {
    if (!target.trim()) {
      setSrc(cardImageFallback());
      return;
    }
    if (safeStored && !scene?.trim()) {
      setSrc(safeStored);
    }

    let cancelled = false;
    const next = cardImageUrl(target, 512, scene || undefined, meaningHint || undefined);
    setSrc(next);
    void resolveCardImage(target, scene || undefined, meaningHint || undefined).then((url) => {
      if (!cancelled) setSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [target, safeStored, scene, meaningHint]);

  return src || cardImageFallback();
}

/** Library and home lists — prefer saved illustration, else emoji face. */
export function CardThumb({
  target,
  stored,
  iconKey,
  partOfSpeech,
  meaningHint,
  className,
}: {
  target: string;
  stored?: string | null;
  scene?: string | null;
  meaningHint?: string | null;
  iconKey?: string | null;
  partOfSpeech?: string | null;
  className?: string;
}) {
  if (isUsableStored(stored)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={stored!}
        alt=""
        loading="lazy"
        decoding="async"
        className={`h-full w-full object-cover ${className ?? ""}`}
      />
    );
  }

  return (
    <CardFaceIcon
      iconKey={iconKey}
      target={target}
      meaningHint={meaningHint}
      partOfSpeech={partOfSpeech}
      size="thumb"
      className={className}
    />
  );
}
