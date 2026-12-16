import { NextRequest, NextResponse } from "next/server";

const HOSTING_TRANSLATE_URL =
  process.env.TRUEHOST_TRANSLATE_API_URL?.trim() ||
  "https://media.moviekitonga.com/api/translate.php";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    const target = body?.target === "sw" ? "sw" : "en";

    if (!text) {
      return NextResponse.json({ translatedText: "" }, { status: 200 });
    }

    const res = await fetch(HOSTING_TRANSLATE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, target }),
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json({ translatedText: text }, { status: 200 });
    }

    const data = await res.json();
    const translatedText =
      typeof data?.translatedText === "string" && data.translatedText.trim()
        ? data.translatedText.trim()
        : text;

    return NextResponse.json({ translatedText }, { status: 200 });
  } catch {
    return NextResponse.json({ translatedText: "" }, { status: 200 });
  }
}
