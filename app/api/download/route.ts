import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_HOSTS = new Set([
  "pub-3d52ab6bb2054a93938d8590a1bcf64b.r2.dev",
]);

function sanitizeFileName(rawFilename: string): string {
  const safeName =
    rawFilename
      .replace(/[\\/:*?"<>|]+/g, "")
      .replace(/[\r\n]+/g, "")
      .trim() || "video.mp4";
  return /\.(mp4|mkv|webm|mov)$/i.test(safeName) ? safeName : `${safeName}.mp4`;
}

function toAsciiFallback(name: string): string {
  const ascii = name.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "");
  return ascii || "video.mp4";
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

  if (parsed.protocol !== "https:") {
    return NextResponse.json({ error: "Only HTTPS is allowed" }, { status: 400 });
  }

  if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
    return NextResponse.json({ error: "Host not allowed" }, { status: 403 });
  }

  if (/\.m3u8(\?|$)/i.test(parsed.pathname + parsed.search)) {
    return NextResponse.json(
      { error: "HLS (.m3u8) streams cannot be downloaded as a single MP4" },
      { status: 400 }
    );
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      method: "GET",
      cache: "no-store",
      redirect: "manual",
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
    const asciiName = toAsciiFallback(finalName);

    const headers = new Headers();
    headers.set(
      "Content-Type",
      upstreamType.startsWith("video/") ? upstreamType : "video/mp4"
    );
    headers.set(
      "Content-Disposition",
      `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(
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
