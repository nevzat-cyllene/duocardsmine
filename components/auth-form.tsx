"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const { language } = useLanguage();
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
        // #region agent log
        fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "2bacad" },
          body: JSON.stringify({
            sessionId: "2bacad",
            runId: "post-fix",
            hypothesisId: "D",
            location: "auth-form.tsx:login-ok",
            message: "Login ok → soft replace (no refresh)",
            data: { at: Date.now(), hasHomeCache: Boolean(window.sessionStorage.getItem("wordnest-home-v1")) },
            timestamp: Date.now(),
          }),
        }).catch(() => {});
        // #endregion
        // Avoid router.refresh() — it blanks the screen while RSC/home reload.
        router.replace("/");
        return;
      }

      setMessage(t(language, "registerOk"));
      setLoading(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t(language, "authFailed"));
      setLoading(false);
    }
  }

  const buttonLabel = loading
    ? t(language, isLogin ? "signingIn" : "signingUp")
    : t(language, isLogin ? "signIn" : "signUp");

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
        placeholder={t(language, "email")}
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
        placeholder={t(language, "password")}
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
            {t(language, "noAccount")}{" "}
            <Link href="/register" className="font-medium text-accent">
              {t(language, "signUp")}
            </Link>
          </>
        ) : (
          <>
            {t(language, "hasAccount")}{" "}
            <Link href="/login" className="font-medium text-accent">
              {t(language, "signIn")}
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
