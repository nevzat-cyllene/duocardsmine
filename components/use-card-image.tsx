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
  const safeStored =
    stored &&
    !isJunkImage(stored) &&
    !isGenericCardImage(stored) &&
    !(/pollinations\.ai/i.test(stored) && !/[?&]key=/.test(stored))
      ? stored
      : "";

  const [src, setSrc] = useState(() => {
    if (target.trim()) return cardImageUrl(target, 512, scene || undefined);
    return cardImageFallback();
  });

  useEffect(() => {
    if (!target.trim()) {
      setSrc(cardImageFallback());
      return;
    }
    let cancelled = false;
    setSrc(cardImageUrl(target, 512, scene || undefined));
    void resolveCardImage(target, scene || undefined).then((url) => {
      if (!cancelled) setSrc(url);
    });
    return () => {
      cancelled = true;
    };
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
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={(event) => {
        event.currentTarget.onerror = null;
        event.currentTarget.src = cardImageFallback();
      }}
    />
  );
}
