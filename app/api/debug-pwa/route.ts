import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Same-origin debug sink for installed Android PWAs (127.0.0.1 ingest is unreachable).
 * Last payload is echoed so we can verify via Vercel logs / follow-up GET if needed.
 */
let last: unknown = null;

export async function POST(request: Request) {
  try {
    last = await request.json();
  } catch {
    last = { error: "invalid-json" };
  }
  console.log("[debug-pwa]", JSON.stringify(last));
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  return NextResponse.json(
    { ok: true, last },
    { headers: { "Cache-Control": "no-store" } },
  );
}
