"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { writeLearnCache } from "@/lib/learn-cache";
import { writePracticeCache } from "@/lib/practice-cache";
import type { LearnQueuePayload } from "@/lib/learn-types";
import type { PracticeCard } from "@/lib/practice-types";

/** Home seeds learn + practice caches and prefetches hot routes for instant taps. */
export function LearnQueuePrefetch({
  payload,
  practiceCards,
}: {
  payload: LearnQueuePayload;
  practiceCards?: PracticeCard[];
}) {
  const router = useRouter();

  useEffect(() => {
    writeLearnCache(payload);
  }, [payload]);

  useEffect(() => {
    if (practiceCards?.length) writePracticeCache(practiceCards);
  }, [practiceCards]);

  useEffect(() => {
    router.prefetch("/learn");
    router.prefetch("/practice");
    router.prefetch("/practice/test");
  }, [router]);

  return null;
}
