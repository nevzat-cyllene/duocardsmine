import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Live deploy fingerprint — PWA polls this and hard-reloads when it changes. */
export function GET() {
  const build =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.VERCEL_DEPLOYMENT_ID ||
    process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
    process.env.NEXT_PUBLIC_BUILD_ID ||
    "dev";

  return NextResponse.json(
    { build },
    {
      headers: {
        "Cache-Control": "private, no-store, no-cache, must-revalidate",
        "CDN-Cache-Control": "no-store",
      },
    },
  );
}
