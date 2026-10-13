"use client";

import type { CSSProperties, ReactNode } from "react";

const hidden: CSSProperties = {
  position: "fixed",
  inset: 0,
  opacity: 0,
  pointerEvents: "none",
  zIndex: -1,
  visibility: "hidden",
};

/** Same visibility pattern as Home — no unmount, no layout flash on tab tap. */
export function TabShellPanel({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="app-page mx-auto min-h-screen w-full max-w-lg overflow-x-hidden px-3 py-3 sm:px-4"
      style={active ? undefined : hidden}
      aria-hidden={!active}
    >
      {children}
    </div>
  );
}
