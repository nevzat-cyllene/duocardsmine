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
