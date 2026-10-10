"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const isLogin = mode === "login";

  useEffect(() => {
    if (!isLogin) return;
    let cancelled = false;
    void (async () => {
      try {
        const supabase = await createClient();
        const { data } = await supabase.auth.getSession();
        if (!cancelled && data.session) router.replace("/");
      } catch {
        /* stay on login */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLogin, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setMessage(""); setLoading(true);
    try {
      const supabase = await createClient();
      const result = isLogin ? await supabase.auth.signInWithPassword({ email, password }) : await supabase.auth.signUp({ email, password });
      if (result.error) throw result.error;
      if (isLogin) router.push("/"); else setMessage("Kayıt başarılı. E-posta doğrulaması gerekiyorsa gelen kutunu kontrol et.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "İşlem tamamlanamadı."); }
    finally { setLoading(false); }
  }

  return <form onSubmit={submit} className="app-card space-y-4 p-5">
    <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="E-posta" className="h-12 w-full rounded-2xl border border-border bg-background px-4 outline-none ring-accent focus:ring-2" />
    <input required minLength={6} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Şifre (en az 6 karakter)" className="h-12 w-full rounded-2xl border border-border bg-background px-4 outline-none ring-accent focus:ring-2" />
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
    {message && <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-700 dark:bg-green-950 dark:text-green-200">{message}</p>}
    <button disabled={loading} type="submit" className="tap-target w-full bg-accent font-semibold text-white disabled:cursor-wait disabled:opacity-60">{loading ? "Bekleyin…" : isLogin ? "Giriş yap" : "Kayıt ol"}</button>
    <p className="text-center text-sm text-muted">{isLogin ? <>Hesabın yok mu? <Link href="/register" className="font-medium text-accent">Kayıt ol</Link></> : <>Zaten hesabın var mı? <Link href="/login" className="font-medium text-accent">Giriş yap</Link></>}</p>
  </form>;
}
