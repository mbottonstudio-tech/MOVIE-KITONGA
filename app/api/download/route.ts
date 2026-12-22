import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_ALLOWED_HOSTS = ["pub-3d52ab6bb2054a93938d8590a1bcf64b.r2.dev"];

const ENV_ALLOWED_HOSTS = (process.env.DOWNLOAD_ALLOWED_HOSTS || "")
  .split(",")
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

const ALLOWED_HOSTS = Array.from(
  new Set([...DEFAULT_ALLOWED_HOSTS, ...ENV_ALLOWED_HOSTS])
);

function sanitizeFileName(rawFilename: string): string {
  const cleaned = rawFilename
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/[\r\n]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const base = cleaned.replace(/\.(mp4|mkv|webm|mov)$/i, "") || "Movie";
  const hasBrand = /movie\s*kitonga/i.test(base);
  const withTag = hasBrand ? base : `HD - ${base} - Movie Kitonga`;
  return `${withTag}.mp4`;
}

function toAsciiFallback(name: string): string {
  const ascii = name.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "");
  return ascii || "HD - Movie - Movie Kitonga.mp4";
}

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "::1" ||
    h.endsWith(".local") ||
    h.startsWith("10.") ||
    h.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
  );
}

export async function GET(req: NextRequest) {
  const rawUrl = (req.nextUrl.searchParams.get("url") || "").trim();
  const rawFilename = (
    req.nextUrl.searchParams.get("filename") || "Movie"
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

  if (isPrivateOrLocalHost(parsed.hostname)) {
    return NextResponse.json({ error: "Host not allowed" }, { status: 403 });
  }

  if (
    ALLOWED_HOSTS.length > 0 &&
    !ALLOWED_HOSTS.includes(parsed.hostname.toLowerCase())
  ) {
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
    headers.set("X-Content-Type-Options", "nosniff");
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
