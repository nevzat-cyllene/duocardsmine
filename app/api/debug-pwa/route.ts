import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Ring buffer — best-effort across warm serverless instances. */
const ring: unknown[] = [];
const MAX = 30;
let last: unknown = null;

export async function POST(request: Request) {
  try {
    last = await request.json();
    ring.push(last);
    if (ring.length > MAX) ring.shift();
  } catch {
    last = { error: "invalid-json" };
  }
  console.log("[debug-pwa]", JSON.stringify(last));
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  return NextResponse.json(
    { ok: true, last, recent: ring.slice(-15) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
