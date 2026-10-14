"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

// display:none when inactive — never leave a fixed full-screen shell that can
// steal taps (INFO overlay / learn keep-alive used to block bottom nav).
const hidden: CSSProperties = {
  display: "none",
};

const shown: CSSProperties = {
  display: "block",
};

/**
 * Keep-alive tab panel: mount children only on first activate so opening the app
 * does not hydrate Library/Practice/Account at once. After first visit, stay mounted
 * (CSS hide) for instant tab switches.
 */
export function TabShellPanel({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(active);

  useEffect(() => {
    if (active) setMounted(true);
  }, [active]);

  if (!mounted) return null;

  return (
    <div
      className="app-page mx-auto min-h-screen w-full max-w-lg overflow-x-hidden px-3 py-3 sm:px-4"
      style={active ? shown : hidden}
      aria-hidden={!active}
    >
      {children}
    </div>
  );
}
