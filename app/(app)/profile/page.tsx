import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { ProfileView } from "@/components/profile-view";
import { resolvePlan } from "@/lib/premium";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  if (!getSupabaseConfig()) {
    return (
      <div className="app-card p-6">
        <h1 className="text-xl font-bold">Hesap bağlantısı eksik</h1>
        <p className="mt-2 text-sm text-muted">
          Vercel’de NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY veya NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY değişkenlerini ekleyip yeniden deploy et.
        </p>
      </div>
    );
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("profiles").select("native_language,target_language,cefr_level,plan").eq("id", user.id).maybeSingle()
    : { data: null };

  const plan = resolvePlan(user?.email, profile?.plan);
  if (user && plan === "PREMIUM" && profile?.plan !== "PREMIUM") {
    await supabase
      .from("profiles")
      .update({ plan: "PREMIUM", updated_at: new Date().toISOString() })
      .eq("id", user.id);
  }

  return (
    <ProfileView
      profile={{
        email: user?.email ?? null,
        plan,
        nativeLanguage: profile?.native_language ?? null,
        targetLanguage: profile?.target_language ?? null,
        cefrLevel: profile?.cefr_level ?? null,
      }}
    />
  );
}
