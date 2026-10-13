import { Suspense } from "react";
import { LearnSkeleton, LearningSessionEntry } from "@/components/learning-session-entry";

/** Static shell: queue from client cache + /api/learn/queue; ?card= opens that card first. */
export default function LearnPage() {
  return (
    <Suspense fallback={<LearnSkeleton />}>
      <LearningSessionEntry />
    </Suspense>
  );
}
