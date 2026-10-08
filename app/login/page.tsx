import { AuthForm } from "@/components/auth-form";
import { AuthBrandLogo } from "@/components/app-logo";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex justify-center">
            <AuthBrandLogo priority />
          </div>
          <p className="text-sm font-semibold tracking-wide">
            Cyllene<span className="text-[#1565C0]">Cards</span>
          </p>
          <h1 className="mt-3 text-3xl font-bold">Tekrar hoş geldin</h1>
          <p className="mt-2 text-muted">Öğrenme alanına giriş yap.</p>
        </div>
        <AuthForm mode="login" />
      </div>
    </main>
  );
}
