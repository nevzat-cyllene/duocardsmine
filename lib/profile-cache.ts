export type CachedProfile = {
  email: string | null;
  plan: string | null;
  nativeLanguage: string | null;
  targetLanguage: string | null;
  cefrLevel: string | null;
};

const KEY = "wordnest-profile-v2";
let memory: CachedProfile | null = null;

export function readProfileCacheSync(): CachedProfile | null {
  return memory;
}

export function readProfileCache(): CachedProfile | null {
  if (memory) return memory;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedProfile;
    if (!parsed || typeof parsed !== "object") return null;
    memory = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function writeProfileCache(data: CachedProfile) {
  memory = data;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* ignore */
  }
}

/** Warm sessionStorage + memory so Account paints the real plan on first tap. */
export function warmProfileCache() {
  if (typeof window === "undefined") return;
  if (memory?.plan) return;
  void (async () => {
    try {
      const { createClient } = await import("@/lib/supabase/browser");
      const { resolvePlan } = await import("@/lib/premium");
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("profiles")
        .select("native_language,target_language,cefr_level,plan")
        .eq("id", user.id)
        .maybeSingle();
      const plan = resolvePlan(user.email, data?.plan);
      writeProfileCache({
        email: user.email ?? null,
        plan,
        nativeLanguage: data?.native_language ?? null,
        targetLanguage: data?.target_language ?? null,
        cefrLevel: data?.cefr_level ?? "B1",
      });
      if (plan === "PREMIUM" && data?.plan !== "PREMIUM") {
        void supabase
          .from("profiles")
          .update({ plan: "PREMIUM", updated_at: new Date().toISOString() })
          .eq("id", user.id);
      }
    } catch {
      /* ignore — Account will fetch on open */
    }
  })();
}
