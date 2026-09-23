"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

export function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  async function logout() {
    setLoading(true);
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();
    if (!error) router.replace("/login");
    setLoading(false);
  }
  return <button type="button" disabled={loading} onClick={logout} className="tap-target w-full border border-border font-semibold text-foreground disabled:opacity-60">{loading ? "Çıkış yapılıyor…" : "Çıkış yap"}</button>;
}
