/** Keep previous route painted; only a light shell if RSC is slow. */
export default function PracticeModeLoading() {
  return (
    <div className="mx-auto flex h-[calc(100dvh-5.5rem)] max-w-md flex-col bg-[#F5F7FA]">
      <div className="-mx-3 mb-2 h-14 shrink-0 bg-white/80 shadow-sm" />
      <div className="flex flex-1 items-center justify-center">
        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-[#E2E8F0]">
          <span className="nav-progress-inline block h-full w-1/2 rounded-full bg-[#00AEEF]" />
        </span>
      </div>
    </div>
  );
}
