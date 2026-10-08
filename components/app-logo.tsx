import Image from "next/image";

type AppLogoProps = {
  size?: number;
  className?: string;
  priority?: boolean;
};

/** Cyllene column mark — bars + pillar only. */
export function AppLogo({ size = 40, className = "", priority = false }: AppLogoProps) {
  return (
    <Image
      src="/brand/logo-transparent.png"
      alt="CylleneCards"
      width={size}
      height={size}
      priority={priority}
      className={`object-contain ${className}`}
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
