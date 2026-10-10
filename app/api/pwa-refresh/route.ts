import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Bounce endpoint for stuck Android PWAs: clears HTTP cache then redirects
 * to the app shell with a cache-busted URL (no service worker required).
 */
export function GET(request: Request) {
  const url = new URL(request.url);
  let to = url.searchParams.get("to") || "/login";
  if (!to.startsWith("/") || to.startsWith("//")) to = "/login";

  const dest = new URL(to, url.origin);
  dest.searchParams.set("_cc", String(Date.now()));

  return NextResponse.redirect(dest.toString(), {
    status: 302,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Clear-Site-Data": '"cache"',
    },
  });
}
