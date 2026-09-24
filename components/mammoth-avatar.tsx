export function MammothAvatar({ size = 40 }: { size?: number }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#FFE0B2]"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 40 40" className="h-[90%] w-[90%]" aria-hidden>
        <ellipse cx="20" cy="24" rx="14" ry="12" fill="#FF8A50" />
        <circle cx="20" cy="16" r="10" fill="#FF9A60" />
        <ellipse cx="8" cy="18" rx="4" ry="7" fill="#FF8A50" />
        <ellipse cx="32" cy="18" rx="4" ry="7" fill="#FF8A50" />
        <circle cx="16" cy="15" r="1.8" fill="#333" />
        <circle cx="24" cy="15" r="1.8" fill="#333" />
        <path d="M18 20 Q20 22 22 20" stroke="#333" strokeWidth="1.2" fill="none" />
        <rect x="14" y="8" width="12" height="4" rx="1" fill="#333" />
        <path d="M12 28 Q10 34 14 36" stroke="#EEE" strokeWidth="2.5" fill="none" />
        <path d="M28 28 Q30 34 26 36" stroke="#EEE" strokeWidth="2.5" fill="none" />
      </svg>
    </div>
  );
}
