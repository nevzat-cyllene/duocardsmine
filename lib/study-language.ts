import type { SupabaseClient } from "@supabase/supabase-js";
import { isAppLanguage } from "@/lib/language-boot";

const ALLOWED = new Set(["tr", "en", "de", "es", "fr", "ku"]);

/** Normalize a study/target language code; empty if unknown. */
export function normalizeStudyLanguage(value: unknown): string {
  const code = String(value || "").trim().toLowerCase().replace(/_/g, "-").split("-")[0] || "";
  if (ALLOWED.has(code) || isAppLanguage(code)) return code;
  return "";
}

/**
 * Prefer the learner’s live UI choice (query/cookie), then profile.
 * Keeps learn/practice queues aligned with cards they just added for that language.
 */
export async function resolveStudyLanguage(
  supabase: SupabaseClient,
  userId: string,
  preferred?: string | null,
): Promise<string> {
  const fromClient = normalizeStudyLanguage(preferred);
  const { data } = await supabase
    .from("profiles")
    .select("target_language")
    .eq("id", userId)
    .maybeSingle();
  const fromProfile = normalizeStudyLanguage(data?.target_language) || "en";
  const resolved = fromClient || fromProfile;

  // Soft-sync profile when the UI language drifted (common after KU/TR switch).
  if (fromClient && fromClient !== fromProfile) {
    void supabase
      .from("profiles")
      .update({ target_language: fromClient, updated_at: new Date().toISOString() })
      .eq("id", userId)
      .then(() => undefined, () => undefined);
  }

  return resolved;
}
