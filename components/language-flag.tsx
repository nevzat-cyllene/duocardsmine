"use client";

/** Renders emoji flags or image paths (e.g. Kurdistan Regional Government SVG). */
export function LanguageFlag({
  flag,
  alt = "",
  className = "",
  size = 18,
}: {
  flag: string;
  alt?: string;
  className?: string;
  size?: number;
}) {
  const isImage = flag.startsWith("/") || flag.startsWith("http");
  if (isImage) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={flag}
        alt={alt}
        width={Math.round(size * 1.35)}
        height={size}
        className={`inline-block rounded-[2px] object-cover align-middle shadow-[0_0_0_1px_rgba(0,0,0,0.06)] ${className}`}
        loading="lazy"
        decoding="async"
      />
    );
  }
  return (
    <span className={`inline-flex leading-none ${className}`} style={{ fontSize: size }}>
      {flag}
    </span>
  );
}
