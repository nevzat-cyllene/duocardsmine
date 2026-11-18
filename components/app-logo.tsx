type AppLogoProps = {
  size?: number;
  className?: string;
  priority?: boolean;
};

/**
 * Plain <img> (not next/image) so login/PWA never depend on the image optimizer
 * or auth middleware blocking /brand/*.
 * Uses /icons/logo.png only for UI — does not touch PWA manifest install config.
 * object-contain keeps the full mark (never crops).
 */
export function AppLogo({ size = 40, className = "", priority = false }: AppLogoProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/logo.png"
      alt="CylleneCards"
      width={size}
      height={size}
      decoding="async"
      {...(priority ? { fetchPriority: "high" as const } : {})}
      className={`object-contain ${className}`}
      style={{ width: size, height: size, objectFit: "contain" }}
    />
  );
}

/** Source pixels of /icons/logo.png (1024). Each bar, then the column, left to right. */
const LOGO_COLUMNS = [
  { x: 181, y: 683, w: 92, h: 104 },
  { x: 292, y: 588, w: 92, h: 198 },
  { x: 403, y: 485, w: 90, h: 302 },
  { x: 513, y: 385, w: 90, h: 402 },
  { x: 616, y: 214, w: 224, h: 572 },
] as const;

/**
 * The real mark, revealed one column at a time from the shared baseline.
 * Same asset as the sign-in screen — nothing is redrawn.
 */
export function OpeningLogo({ size = 288 }: { size?: number }) {
  return (
    <div className="logo-rise" style={{ width: size, height: size }} aria-hidden="true">
      {LOGO_COLUMNS.map((column) => (
        <span
          key={column.x}
          className="logo-rise-col"
          style={{
            left: `${(column.x / 1024) * 100}%`,
            top: `${(column.y / 1024) * 100}%`,
            width: `${(column.w / 1024) * 100}%`,
            height: `${(column.h / 1024) * 100}%`,
            ["--x" as string]: column.x,
            ["--y" as string]: column.y,
            ["--w" as string]: column.w,
            ["--h" as string]: column.h,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/logo.png" alt="" draggable={false} />
        </span>
      ))}
    </div>
  );
}

/** Auth mark — full logo visible, no hero crop. */
export function AuthBrandLogo({ priority = false }: { priority?: boolean }) {
  return (
    <div className="mx-auto flex h-[288px] w-[288px] max-w-full items-center justify-center overflow-visible">
      <AppLogo size={288} priority={priority} />
    </div>
  );
}

export function AppWordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 leading-none ${className}`}>
      <AppLogo size={28} className="shrink-0" />
      <span className="text-[15px] font-semibold tracking-wide text-[#1A1A1A]">
        Cyllene<span className="text-[#1565C0]">Cards</span>
      </span>
    </span>
  );
}
