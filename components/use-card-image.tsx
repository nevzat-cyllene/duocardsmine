"use client";

import { useEffect, useState } from "react";
import {
  cardImageFallback,
  cardImageUrl,
  isGenericCardImage,
  isJunkImage,
  resolveCardImage,
} from "@/lib/card-image";

export function useCardImage(target: string, stored?: string | null, scene?: string | null) {
  const safeStored = stored && !isJunkImage(stored) && !isGenericCardImage(stored) ? stored : "";
  const [src, setSrc] = useState(() => {
    if (safeStored) return safeStored;
    return cardImageUrl(target, 512, scene || undefined);
  });

  useEffect(() => {
    if (!target.trim()) {
      setSrc(cardImageFallback());
      return;
    }
    // Saved good illustration, and no fresher scene yet → keep it
    if (safeStored && !scene) {
      setSrc(safeStored);
      return;
    }
    // No scene yet → clean generic only (never random AI chaos)
    if (!scene?.trim()) {
      setSrc(safeStored || cardImageFallback());
      return;
    }
    let cancelled = false;
    setSrc(cardImageUrl(target, 512, scene));
    void resolveCardImage(target, scene).then((url) => {
      if (!cancelled) setSrc(url);
    });
    return () => { cancelled = true; };
  }, [target, safeStored, scene]);

  return src || cardImageFallback();
}

export function CardThumb({
  target,
  stored,
  scene,
  className,
}: {
  target: string;
  stored?: string | null;
  scene?: string | null;
  className?: string;
}) {
  const src = useCardImage(target, stored, scene);
  return (
    <img
      src={src}
      alt=""
      className={className || "h-full w-full object-cover"}
      onError={(event) => {
        event.currentTarget.onerror = null;
        event.currentTarget.src = cardImageFallback();
      }}
    />
  );
}
