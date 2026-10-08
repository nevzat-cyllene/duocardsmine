export default function PracticeModeLoading() {
  return (
    <div className="mx-auto flex h-[calc(100dvh-5.5rem)] max-w-md flex-col">
      <div className="-mx-3 mb-2 h-14 shrink-0 animate-pulse bg-white shadow-sm" />
      <div className="space-y-3 pt-2">
        <div className="flex items-start gap-2">
          <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-[#E8ECF0]" />
          <div className="h-24 w-[82%] animate-pulse rounded-[16px] bg-white shadow-soft" />
        </div>
        <div className="mt-3 space-y-2">
          <div className="h-12 w-full animate-pulse rounded-[14px] bg-white" />
          <div className="h-12 w-full animate-pulse rounded-[14px] bg-white" />
          <div className="h-12 w-full animate-pulse rounded-[14px] bg-white" />
        </div>
      </div>
    </div>
  );
}
