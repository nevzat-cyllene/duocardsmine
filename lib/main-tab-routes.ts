/** Bottom-nav root routes — kept mounted in AppShell for instant switches. */
export const MAIN_TAB_PATHS = ["/", "/practice", "/games", "/library", "/profile"] as const;

export type MainTabPath = (typeof MAIN_TAB_PATHS)[number];

export function isMainTabPath(pathname: string): pathname is MainTabPath {
  return (MAIN_TAB_PATHS as readonly string[]).includes(pathname);
}
