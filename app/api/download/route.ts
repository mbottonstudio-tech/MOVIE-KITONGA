import { NextRequest, NextResponse } from "next/server";

const ALLOWED_HOSTS = new Set([
  "pub-3d52ab6bb2054a93938d8590a1bcf64b.r2.dev",
  "vz-b040c8d6-ca7.b-cdn.net",
]);

function isAllowedHost(hostname: string): boolean {
  const clean = hostname.toLowerCase().trim();
  if (ALLOWED_HOSTS.has(clean)) return true;
  if (clean.endsWith(".b-cdn.net")) return true;
  return false;
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get("url") || "";
  const rawFilename = req.nextUrl.searchParams.get("filename") || "video.mp4";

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

  if (!isAllowedHost(parsed.hostname)) {
    return NextResponse.json({ error: "Host not allowed" }, { status: 403 });
  }

  const upstream = await fetch(parsed.toString(), { cache: "no-store" });
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json(
      { error: "Failed to fetch video" },
      { status: upstream.status || 502 }
    );
  }

  const safeName =
    rawFilename.replace(/[\\/:*?"<>|]+/g, "").trim() || "video.mp4";
  const finalName = /\.[a-z0-9]{2,5}$/i.test(safeName)
    ? safeName
    : `${safeName}.mp4`;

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

  const contentLength = upstream.headers.get("content-length");
  if (contentLength) {
    headers.set("Content-Length", contentLength);
  }

  return new NextResponse(upstream.body, {
    status: 200,
    headers,
  });
}
