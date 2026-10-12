"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";

/** Wired for Supabase Google provider — enable NEXT_PUBLIC_GOOGLE_AUTH after dashboard setup. */
export function GoogleAuthButton({ mode }: { mode: "login" | "register" }) {
  const { language } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const enabled = (process.env.NEXT_PUBLIC_GOOGLE_AUTH || "").toLowerCase() === "true";

  async function startGoogle() {
    if (!enabled || loading) return;
    setError("");
    setLoading(true);
    try {
      const supabase = await createClient();
      const origin = window.location.origin;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${origin}/auth/callback`,
          queryParams: { access_type: "offline", prompt: "select_account" },
        },
      });
      if (oauthError) throw oauthError;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t(language, "authFailed"));
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={!enabled || loading}
        onClick={() => void startGoogle()}
        className="tap-target flex w-full items-center justify-center gap-2 rounded-2xl border border-[#E2E8F0] bg-white font-semibold text-[#1E293B] transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55"
        title={enabled ? undefined : t(language, "googleAuthSoon")}
      >
        {loading ? (
          <Loader2 size={18} className="animate-spin" aria-hidden />
        ) : (
          <GoogleGlyph />
        )}
        <span>
          {enabled
            ? t(language, mode === "login" ? "googleSignIn" : "googleSignUp")
            : t(language, "googleAuthSoon")}
        </span>
      </button>
      {error ? (
        <p role="alert" className="text-center text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function GoogleGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.9 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.5-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 16.1 19 13 24 13c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 16.3 4 9.6 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.3 35.1 26.8 36 24 36c-5.3 0-9.7-3.1-11.3-7.5l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-1.1 3.2-3.5 5.7-6.1 7.1l.1.1 6.2 5.2C37.8 38.5 44 33.5 44 24c0-1.3-.1-2.5-.4-3.5z"
      />
    </svg>
  );
}
