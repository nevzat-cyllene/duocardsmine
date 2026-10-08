export default function ProfileLoading() {
  return (
    <div className="animate-pulse space-y-6">
      <div>
        <div className="h-4 w-16 rounded bg-white" />
        <div className="mt-2 h-9 w-36 rounded bg-white" />
      </div>
      <div className="flex items-center gap-4 rounded-[16px] bg-white p-5">
        <div className="h-16 w-16 rounded-full bg-[#EEF2F6]" />
        <div className="flex-1 space-y-2">
          <div className="h-5 w-40 rounded bg-[#EEF2F6]" />
          <div className="h-4 w-28 rounded bg-[#EEF2F6]" />
        </div>
      </div>
      <div className="h-20 rounded-[16px] bg-white" />
      <div className="h-20 rounded-[16px] bg-white" />
      <div className="h-12 rounded-2xl bg-white" />
    </div>
  );
}
