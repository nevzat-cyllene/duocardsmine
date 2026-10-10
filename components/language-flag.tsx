"use client";

/** Inline KRG flag — no network fetch, so it never flickers on refresh like a lazy <img>. */
function KurdistanFlag({
  width,
  height,
  className,
  alt,
}: {
  width: number;
  height: number;
  className?: string;
  alt: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 900 600"
      width={width}
      height={height}
      role="img"
      aria-label={alt || "Kurdistan"}
      className={`inline-block rounded-[2px] align-middle shadow-[0_0_0_1px_rgba(0,0,0,0.06)] ${className || ""}`}
    >
      <rect width="900" height="200" y="0" fill="#ED2024" />
      <rect width="900" height="200" y="200" fill="#FFFFFF" />
      <rect width="900" height="200" y="400" fill="#278E43" />
      <g transform="translate(450 300)" fill="#FEBD11">
        <circle r="58" />
        <g>
          {Array.from({ length: 21 }, (_, i) => (
            <path
              key={i}
              d="M0-78 L7-118 L-7-118 Z"
              transform={`rotate(${(360 / 21) * i})`}
            />
          ))}
        </g>
      </g>
    </svg>
  );
}

/** Renders emoji flags or the Kurdistan SVG (inlined — never reloads on refresh). */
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
  const width = Math.round(size * 1.35);
  const height = size;

  if (flag.includes("kurdistan") || flag === "ku-krg") {
    // #region agent log
    fetch("http://127.0.0.1:7576/ingest/03efb809-4d3e-49b8-8e4c-3d741a20de82", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "2bacad" },
      body: JSON.stringify({
        sessionId: "2bacad",
        runId: "post-fix",
        hypothesisId: "SVG",
        location: "language-flag.tsx",
        message: "Render inline Kurdistan flag",
        data: { flag, size },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
    return <KurdistanFlag width={width} height={height} className={className} alt={alt} />;
  }

  const isImage = flag.startsWith("/") || flag.startsWith("http");
  if (isImage) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={flag}
        alt={alt}
        width={width}
        height={height}
        className={`inline-block rounded-[2px] object-cover align-middle shadow-[0_0_0_1px_rgba(0,0,0,0.06)] ${className}`}
        loading="eager"
        decoding="sync"
        fetchPriority="high"
      />
    );
  }

  return (
    <span className={`inline-flex leading-none ${className}`} style={{ fontSize: size }}>
      {flag}
    </span>
  );
}
