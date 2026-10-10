import { Suspense } from "react";
import { LearningSessionEntry } from "@/components/learning-session-entry";

/** Static shell: queue from client cache + /api/learn/queue; ?card= opens that card first. */
export default function LearnPage() {
  return (
    <Suspense fallback={null}>
      <LearningSessionEntry />
    </Suspense>
  );
}
