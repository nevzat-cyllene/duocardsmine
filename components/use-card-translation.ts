"use client";

import { useEffect, useRef, useState } from "react";
import { CardTranslationController, type CardTranslationState } from "@/lib/card-translation";

export function useCardTranslation(from: string, to: string, initial = { target: "", translation: "" }) {
  const [state, setState] = useState<CardTranslationState>({
    ...initial,
    lookingUp: false,
    error: "",
    notice: "",
    revision: 0,
    enriched: null,
  });
  const controllerRef = useRef<CardTranslationController | null>(null);
  if (!controllerRef.current) controllerRef.current = new CardTranslationController(from, to, initial, setState);
  const controller = controllerRef.current;
  useEffect(() => {
    controller.configure(from, to);
    return () => controller.cancel();
  }, [controller, from, to]);
  return { ...state, controller };
}
