type AppLogoProps = {
  size?: number;
  className?: string;
  priority?: boolean;
};

/**
 * Plain <img> (not next/image) so login/PWA never depend on the image optimizer
 * or auth middleware blocking /brand/*.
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
      style={{ width: size, height: size }}
    />
  );
}

/** Login/register hero — full columns including bases, proportional (never cropped). */
export function AuthBrandLogo({ priority = false }: { priority?: boolean }) {
  return (
    <div className="mx-auto w-[min(92vw,22.5rem)] max-w-full overflow-visible px-1 pb-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/logo-transparent.png"
        alt="CylleneCards"
        width={1600}
        height={1562}
        decoding="async"
        {...(priority ? { fetchPriority: "high" as const } : {})}
        className="mx-auto block h-auto w-full object-contain object-center"
      />
    </div>
  );
}

export function AppWordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <AppLogo size={28} />
      <span className="text-[15px] font-semibold tracking-wide text-[#1A1A1A]">
        Cyllene<span className="text-[#1565C0]">Cards</span>
      </span>
    </span>
  );
}
