import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { text?: string; from?: string; to?: string };
    const text = (body.text || "").trim().slice(0, 200);
    if (text.length < 1) return NextResponse.json({ translation: "" });

    const from = body.from || "en";
    const to = body.to || "tr";
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(`${from}|${to}`)}`;
    const response = await fetch(url, { next: { revalidate: 0 } });
    const data = await response.json() as { responseData?: { translatedText?: string } };
    const translation = String(data.responseData?.translatedText || "").trim();
    if (!translation || translation.toLowerCase() === text.toLowerCase()) {
      return NextResponse.json({ translation: "" });
    }
    return NextResponse.json({ translation });
  } catch (error) {
    console.error("translate error", error);
    return NextResponse.json({ translation: "" });
  }
}
