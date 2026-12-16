import { NextRequest, NextResponse } from "next/server";

function sanitizeFileName(rawFilename: string): string {
  const safeName =
    rawFilename.replace(/[\\/:*?"<>|]+/g, "").trim() || "video.mp4";
  return /\.[a-z0-9]{2,5}$/i.test(safeName) ? safeName : `${safeName}.mp4`;
}

export async function GET(req: NextRequest) {
  const rawUrl = (req.nextUrl.searchParams.get("url") || "").trim();
  const rawFilename = (
    req.nextUrl.searchParams.get("filename") || "video.mp4"
  ).trim();

  if (!rawUrl) {
    return NextResponse.json({ error: "Missing url" }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return NextResponse.json({ error: "Invalid protocol" }, { status: 400 });
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      method: "GET",
      cache: "no-store",
    });

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { error: "Failed to fetch video" },
        { status: upstream.status || 502 }
      );
    }

    const finalName = sanitizeFileName(rawFilename);
    const headers = new Headers();
    headers.set(
      "Content-Type",
      upstream.headers.get("content-type") || "video/mp4"
    );
    headers.set(
      "Content-Disposition",
      `attachment; filename="${finalName}"; filename*=UTF-8''${encodeURIComponent(
        finalName
      )}`
    );
    headers.set("Cache-Control", "no-store");

    const contentLength = upstream.headers.get("content-length");
    if (contentLength) {
      headers.set("Content-Length", contentLength);
    }

    return new NextResponse(upstream.body, {
      status: 200,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch video" },
      { status: 502 }
    );
  }
}
