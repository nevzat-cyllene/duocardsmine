import { PracticeModeEntry } from "@/components/practice-mode-entry";
import { redirect } from "next/navigation";

/** Static shell: cards come from client cache (home/practice prefetch) + /api/practice/cards. */
export default async function PracticeModePage({
  params,
}: {
  params: Promise<{ mode: string }>;
}) {
  const { mode } = await params;
  if (mode === "match" || mode === "fill" || mode === "link") {
    redirect(`/games/${mode}`);
  }
  return <PracticeModeEntry mode={mode} />;
}
