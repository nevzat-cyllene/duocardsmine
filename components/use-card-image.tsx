"use client";

import { useEffect, useState } from "react";
import {
  cardImageFallback,
  cardImageUrl,
  isGeneratedImage,
  isGenericCardImage,
  resolveCardImage,
} from "@/lib/card-image";

export function useCardImage(target: string, stored?: string | null) {
  const safeStored = stored && !isGeneratedImage(stored) && !isGenericCardImage(stored) ? stored : "";
  const [src, setSrc] = useState(safeStored || cardImageUrl(target));

  useEffect(() => {
    if (!target.trim()) {
      setSrc(cardImageFallback());
      return;
    }
    if (safeStored) {
      setSrc(safeStored);
      return;
    }
    let cancelled = false;
    setSrc(cardImageUrl(target));
    void resolveCardImage(target).then((url) => {
      if (!cancelled) setSrc(url);
    });
    return () => { cancelled = true; };
  }, [target, safeStored]);

  return src || cardImageFallback();
}

export function CardThumb({ target, stored, className }: { target: string; stored?: string | null; className?: string }) {
  const src = useCardImage(target, stored);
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
