"use client";

import { useEffect, useState } from "react";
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
 * - Else wait for AI mnemonic imageScene, then hit Pollinations through the proxy.
 * - Never invent an image from the bare word (that produced nonsense).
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
    if (safeStored && !scene?.trim()) {
      setSrc(safeStored);
      return;
    }
    if (!scene?.trim()) {
      // Keep a prior good image while enrich is still loading the scene.
      if (safeStored) {
        setSrc(safeStored);
        return;
      }
      setSrc(cardImageFallback());
      return;
    }

    let cancelled = false;
    const next = cardImageUrl(target, 512, scene, meaningHint || undefined);
    setSrc(next);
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
