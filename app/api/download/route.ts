import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sanitizeFileName(rawFilename: string): string {
  const safeName =
    rawFilename
      .replace(/[\\/:*?"<>|]+/g, "")
      .replace(/[\r\n]+/g, "")
      .trim() || "video.mp4";
  return /\.(mp4|mkv|webm|mov)$/i.test(safeName) ? safeName : `${safeName}.mp4`;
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

  if (/\.m3u8(\?|$)/i.test(parsed.pathname + parsed.search)) {
    return NextResponse.json(
      { error: "HLS (.m3u8) streams cannot be downloaded as a single MP4" },
      { status: 400 }
    );
  }

  try {
    const forwardHeaders = new Headers();
    const range = req.headers.get("range");
    if (range) {
      forwardHeaders.set("Range", range);
    }

    const upstream = await fetch(parsed.toString(), {
      method: "GET",
      headers: forwardHeaders,
      cache: "no-store",
      redirect: "follow",
    });

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { error: "Failed to fetch video" },
        { status: upstream.status || 502 }
      );
    }

    const upstreamType = (
      upstream.headers.get("content-type") || ""
    ).toLowerCase();

    // Zuia kuhifadhi ukurasa wa HTML/JSON kama .mp4
    if (
      upstreamType.includes("text/html") ||
      upstreamType.includes("application/json") ||
      upstreamType.includes("mpegurl")
    ) {
      return NextResponse.json(
        { error: "Upstream did not return a direct video file" },
        { status: 415 }
      );
    }

    const finalName = sanitizeFileName(rawFilename);
    const headers = new Headers();
    headers.set(
      "Content-Type",
      upstreamType.startsWith("video/") ? upstreamType : "video/mp4"
    );
    headers.set(
      "Content-Disposition",
      `attachment; filename="${finalName}"; filename*=UTF-8''${encodeURIComponent(
        finalName
      )}`
    );
    headers.set("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
    headers.set("Cache-Control", "no-store");

    for (const key of ["content-length", "content-range"]) {
      const val = upstream.headers.get(key);
      if (val) headers.set(key, val);
    }

    return new NextResponse(upstream.body, {
      status: upstream.status === 206 ? 206 : 200,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch video" },
      { status: 502 }
    );
  }
}
