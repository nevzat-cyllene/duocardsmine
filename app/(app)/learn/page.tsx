import { LearningSessionEntry } from "@/components/learning-session-entry";

/** Static shell: the queue comes from the client cache (filled on the home page) and /api/learn/queue. */
export default function LearnPage() {
  return <LearningSessionEntry />;
}
