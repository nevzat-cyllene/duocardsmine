"use client";

import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { AuthBrandLogo } from "@/components/app-logo";
import { useLanguage } from "@/components/language-provider";
import { t } from "@/lib/i18n";

export function AuthScreen({ mode }: { mode: "login" | "register" }) {
  const { language } = useLanguage();
  const isLogin = mode === "login";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F7FA] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex justify-center">
            <AuthBrandLogo priority />
          </div>
          <p className="text-sm font-semibold tracking-wide">
            Cyllene<span className="text-[#1565C0]">Cards</span>
          </p>
          <h1 className="mt-3 text-3xl font-bold">
            {t(language, isLogin ? "loginWelcome" : "registerWelcome")}
          </h1>
          <p className="mt-2 text-muted">
            {t(language, isLogin ? "loginHint" : "registerHint")}
          </p>
        </div>
        <Suspense fallback={<div className="app-card h-48 animate-pulse p-5" />}>
          <AuthForm mode={mode} />
        </Suspense>
      </div>
    </main>
  );
}
