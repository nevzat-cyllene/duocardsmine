"use client";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-sm font-semibold text-[#C62828]">Bir hata oluştu</p>
      <p className="text-xs text-muted">{error?.message || "Beklenmeyen hata"}</p>
      <button type="button" className="duo-btn" onClick={() => reset()}>
        Tekrar dene
      </button>
    </div>
  );
}
