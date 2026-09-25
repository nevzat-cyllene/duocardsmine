"use client";

import { useEffect, useState } from "react";
import {
  cardImageFallback,
  cardImageUrl,
  isGenericCardImage,
  isJunkImage,
  resolveCardImage,
} from "@/lib/card-image";

/**
 * WordUp-style: wait for a real mnemonic scene from AI before requesting an image.
 * Bare-word generation is intentionally disabled (it produces nonsense).
 */
export function useCardImage(
  target: string,
  stored?: string | null,
  scene?: string | null,
  meaningHint?: string | null,
) {
  const safeStored =
    stored &&
    !isJunkImage(stored) &&
    !isGenericCardImage(stored) &&
    !(/pollinations\.ai/i.test(stored) && !/[?&]key=/.test(stored))
      ? stored
      : "";

  const [src, setSrc] = useState(() => {
    if (safeStored) return safeStored;
    if (target.trim() && scene?.trim()) {
      return cardImageUrl(target, 512, scene, meaningHint || undefined);
    }
    return cardImageFallback();
  });

  useEffect(() => {
    if (!target.trim()) {
      setSrc(cardImageFallback());
      return;
    }
    // Keep a previously saved good illustration until a fresher scene arrives
    if (safeStored && !scene?.trim()) {
      setSrc(safeStored);
      return;
    }
    if (!scene?.trim()) {
      setSrc(cardImageFallback());
      return;
    }

    let cancelled = false;
    setSrc(cardImageUrl(target, 512, scene, meaningHint || undefined));
    void resolveCardImage(target, scene, meaningHint || undefined).then((url) => {
      if (!cancelled) setSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [target, safeStored, scene, meaningHint]);

  return src || cardImageFallback();
}

export function CardThumb({
  target,
  stored,
  scene,
  meaningHint,
  className,
}: {
  target: string;
  stored?: string | null;
  scene?: string | null;
  meaningHint?: string | null;
  className?: string;
}) {
  const src = useCardImage(target, stored, scene, meaningHint);
  return (
    <img
      src={src}
      alt=""
      className={className || "h-full w-full object-cover"}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={(event) => {
        event.currentTarget.onerror = null;
        event.currentTarget.src = cardImageFallback();
      }}
    />
  );
}
