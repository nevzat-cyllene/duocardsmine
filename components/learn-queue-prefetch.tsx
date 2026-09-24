"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { writeLearnCache } from "@/lib/learn-cache";
import type { LearnQueuePayload } from "@/lib/learn-types";

/** Home page drops the learn queue into the client cache so START LEARNING paints the first card instantly. */
export function LearnQueuePrefetch({ payload }: { payload: LearnQueuePayload }) {
  const router = useRouter();

  useEffect(() => {
    writeLearnCache(payload);
  }, [payload]);

  useEffect(() => {
    router.prefetch("/learn");
  }, [router]);

  return null;
}
