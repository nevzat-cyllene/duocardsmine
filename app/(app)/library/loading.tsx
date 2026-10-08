export default function LibraryLoading() {
  return (
    <div className="animate-pulse space-y-5 pb-5">
      <div className="flex items-center justify-between px-0.5">
        <div className="h-10 w-10 rounded-full bg-white" />
        <div className="h-8 w-28 rounded-full bg-white" />
        <div className="h-10 w-10 rounded-full bg-white" />
      </div>
      <div className="space-y-2">
        <div className="h-5 w-24 rounded bg-white" />
        <div className="flex gap-2.5 overflow-hidden">
          <div className="h-28 w-[146px] shrink-0 rounded-[12px] bg-white" />
          <div className="h-28 w-[146px] shrink-0 rounded-[12px] bg-white" />
          <div className="h-28 w-[146px] shrink-0 rounded-[12px] bg-white" />
        </div>
      </div>
      <div className="space-y-2">
        <div className="h-5 w-20 rounded bg-white" />
        <div className="flex gap-2.5 overflow-hidden">
          <div className="h-32 w-[146px] shrink-0 rounded-[12px] bg-white" />
          <div className="h-32 w-[146px] shrink-0 rounded-[12px] bg-white" />
        </div>
      </div>
    </div>
  );
}
