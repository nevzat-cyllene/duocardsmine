import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Bounce endpoint for stuck Android PWAs: clears HTTP cache then redirects
 * to a deploy-pinned app URL.
 */
export function GET(request: Request) {
  const url = new URL(request.url);
  let to = url.searchParams.get("to") || "/login";
  if (!to.startsWith("/") || to.startsWith("//")) to = "/login";

  const pin = (
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.VERCEL_DEPLOYMENT_ID ||
    ""
  ).slice(0, 7);

  const dest = new URL(to, url.origin);
  dest.searchParams.set("_cc", String(Date.now()));
  if (pin) dest.searchParams.set("v", pin);

  return NextResponse.redirect(dest.toString(), {
    status: 302,
    headers: {
      "Cache-Control": "private, no-store, no-cache, must-revalidate",
      "CDN-Cache-Control": "no-store",
      "Clear-Site-Data": '"cache"',
    },
  });
}
