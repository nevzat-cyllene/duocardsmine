import { PracticeModeEntry } from "@/components/practice-mode-entry";

/** Static shell: cards come from client cache (home/practice prefetch) + /api/practice/cards. */
export default async function PracticeModePage({
  params,
}: {
  params: Promise<{ mode: string }>;
}) {
  const { mode } = await params;
  return <PracticeModeEntry mode={mode} />;
}
