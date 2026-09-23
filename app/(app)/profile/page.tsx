import { Settings2, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "@/components/logout-button";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  if (!getSupabaseConfig()) return <SetupMessage />;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = user ? await supabase.from("profiles").select("native_language,target_language,cefr_level,plan").eq("id", user.id).maybeSingle() : { data: null };
  return <div className="space-y-6"><header><p className="text-sm text-muted">Hesap</p><h1 className="mt-1 text-3xl font-bold">Profil</h1></header>
    <div className="app-card p-5"><div className="flex items-center gap-4"><div className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-xl font-bold text-white">{user?.email?.[0]?.toUpperCase() ?? "W"}</div><div className="min-w-0"><p className="truncate font-semibold">{user?.email ?? "Oturum bulunamadı"}</p><p className="text-sm text-muted">{profile?.plan ?? "FREE"} plan · {profile?.target_language?.toUpperCase() ?? "EN"} öğreniliyor</p></div></div></div>
    <div className="space-y-2"><div className="app-card flex items-center gap-3 p-4"><ShieldCheck className="text-accent" size={20} /><div><p className="font-medium">Gizlilik öncelikli</p><p className="text-sm text-muted">Kartların yalnızca hesabına ait.</p></div></div><div className="app-card flex items-center gap-3 p-4"><Settings2 className="text-muted" size={20} /><div><p className="font-medium">Öğrenme ayarları</p><p className="text-sm text-muted">Ana dil: {profile?.native_language?.toUpperCase() ?? "TR"} · Seviye: {profile?.cefr_level ?? "B1"}</p></div></div></div>
    <LogoutButton />
  </div>;
}

function SetupMessage() { return <div className="app-card p-6"><h1 className="text-xl font-bold">Hesap bağlantısı eksik</h1><p className="mt-2 text-sm text-muted">Vercel’de NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY veya NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY değişkenlerini ekleyip yeniden deploy et.</p></div>; }
