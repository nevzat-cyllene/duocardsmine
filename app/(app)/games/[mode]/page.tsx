import { PracticeModeEntry } from "@/components/practice-mode-entry";
import { notFound } from "next/navigation";

const ALLOWED = new Set(["match", "fill"]);

/** Same card cache as practice; only match + fill are hosted under /games. */
export default async function GamesModePage({
  params,
}: {
  params: Promise<{ mode: string }>;
}) {
  const { mode } = await params;
  if (!ALLOWED.has(mode)) notFound();
  return <PracticeModeEntry mode={mode} />;
}
