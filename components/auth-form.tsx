"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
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
    event.preventDefault();
    if (loading) return;
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const supabase = await createClient();
      const result = isLogin
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({ email: email.trim(), password });
      if (result.error) throw result.error;

      if (isLogin) {
        // Stay in loading until the app route takes over — don't flash "Giriş yap".
        router.replace("/");
        router.refresh();
        return;
      }

      setMessage("Kayıt başarılı. E-posta doğrulaması gerekiyorsa gelen kutunu kontrol et.");
      setLoading(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "İşlem tamamlanamadı.");
      setLoading(false);
    }
  }

  const buttonLabel = loading
    ? isLogin
      ? "Giriş yapılıyor…"
      : "Hesap oluşturuluyor…"
    : isLogin
      ? "Giriş yap"
      : "Kayıt ol";

  return (
    <form onSubmit={submit} className="app-card space-y-4 p-5" aria-busy={loading}>
      <input
        required
        type="email"
        autoComplete="email"
        inputMode="email"
        value={email}
        disabled={loading}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="E-posta"
        className="h-12 w-full rounded-2xl border border-border bg-background px-4 outline-none ring-accent transition focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60"
      />
      <input
        required
        minLength={6}
        type="password"
        autoComplete={isLogin ? "current-password" : "new-password"}
        value={password}
        disabled={loading}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="Şifre (en az 6 karakter)"
        className="h-12 w-full rounded-2xl border border-border bg-background px-4 outline-none ring-accent transition focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60"
      />
      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-700 dark:bg-green-950 dark:text-green-200">
          {message}
        </p>
      ) : null}
      <button
        disabled={loading}
        type="submit"
        className="tap-target flex w-full items-center justify-center gap-2 bg-accent font-semibold text-white disabled:cursor-wait disabled:opacity-90"
      >
        {loading ? <Loader2 size={18} className="animate-spin" aria-hidden /> : null}
        <span>{buttonLabel}</span>
      </button>
      <p className={`text-center text-sm text-muted transition ${loading ? "pointer-events-none opacity-40" : ""}`}>
        {isLogin ? (
          <>
            Hesabın yok mu?{" "}
            <Link href="/register" className="font-medium text-accent">
              Kayıt ol
            </Link>
          </>
        ) : (
          <>
            Zaten hesabın var mı?{" "}
            <Link href="/login" className="font-medium text-accent">
              Giriş yap
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
