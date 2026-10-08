/** Chat avatar uses the Cyllene column mark. */
export function MammothAvatar({ size = 40 }: { size?: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-[#E3E8EF]"
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/logo.png"
        alt=""
        width={Math.round(size * 0.78)}
        height={Math.round(size * 0.78)}
        className="object-contain"
        decoding="async"
      />
    </div>
  );
}
