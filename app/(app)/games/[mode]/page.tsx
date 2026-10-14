import { PracticeModeEntry } from "@/components/practice-mode-entry";
import { notFound } from "next/navigation";

const ALLOWED = new Set(["match", "fill", "link"]);

/** Same card cache as practice; match / fill / link hosted under /games. */
export default async function GamesModePage({
  params,
}: {
  params: Promise<{ mode: string }>;
}) {
  const { mode } = await params;
  if (!ALLOWED.has(mode)) notFound();
  return <PracticeModeEntry mode={mode} />;
}
