/** Instant chrome while edit page streams — same shell as new-card loading. */
export default function EditCardLoading() {
  return (
    <div className="min-h-screen bg-[#F3F7FB] -mx-3 px-0 pb-6 sm:-mx-4">
      <header className="flex items-center justify-end px-3 pt-2">
        <div className="h-10 w-10 animate-pulse rounded-full bg-[#E2E8F0]" />
      </header>
      <div className="mx-auto w-full max-w-lg space-y-3 px-3 pt-2">
        <div className="h-14 animate-pulse rounded-[16px] bg-white shadow-sm" />
        <div className="h-14 animate-pulse rounded-[16px] bg-white shadow-sm" />
        <div className="h-40 animate-pulse rounded-[20px] bg-white shadow-sm" />
        <div className="h-24 animate-pulse rounded-[16px] bg-white shadow-sm" />
        <div className="mx-auto mt-4 h-12 w-48 animate-pulse rounded-full bg-[#CFE8F7]" />
      </div>
    </div>
  );
}