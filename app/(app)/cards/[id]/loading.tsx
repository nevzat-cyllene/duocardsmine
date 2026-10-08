export default function CardInfoLoading() {
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#F5F7FA]">
      <div className="h-14 shrink-0 animate-pulse bg-white shadow-sm" />
      <div className="space-y-3 px-3 pt-3">
        <div className="flex items-start gap-2.5">
          <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-[#E8ECF0]" />
          <div className="h-28 w-[82%] animate-pulse rounded-[18px] bg-white shadow-sm" />
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="h-16 animate-pulse rounded-[14px] bg-white" />
          <div className="h-16 animate-pulse rounded-[14px] bg-white" />
          <div className="h-16 animate-pulse rounded-[14px] bg-white" />
          <div className="h-16 animate-pulse rounded-[14px] bg-white" />
        </div>
      </div>
    </div>
  );
}
