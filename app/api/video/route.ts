import { NextRequest, NextResponse } from "next/server";

function extractDriveId(input: string): string {
  const clean = input.trim();
  const match = clean.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  const idParam = clean.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParam) return idParam[1];
  return clean;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawId = searchParams.get("id");
  const isDownload = searchParams.get("download") === "1";

  if (!rawId || !rawId.trim()) {
    return NextResponse.json({ error: "Missing video id" }, { status: 400 });
  }

  const fileId = extractDriveId(rawId);
  const sourceUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}&confirm=t`;
  const rangeHeader = req.headers.get("range");

  try {
    const upstreamRes = await fetch(sourceUrl, {
      headers: rangeHeader ? { Range: rangeHeader } : {},
      redirect: "follow",
    });

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      return NextResponse.json(
        { error: "Failed to fetch video stream from Google Drive" },
        { status: upstreamRes.status }
      );
    }

    const headers = new Headers();
    const upstreamType = upstreamRes.headers.get("content-type") || "";
    headers.set(
      "Content-Type",
      upstreamType.includes("text/html") ? "video/mp4" : upstreamType || "video/mp4"
    );
    headers.set("Accept-Ranges", "bytes");

    const contentLength = upstreamRes.headers.get("content-length");
    if (contentLength) headers.set("Content-Length", contentLength);

    const contentRange = upstreamRes.headers.get("content-range");
    if (contentRange) headers.set("Content-Range", contentRange);

    if (isDownload) {
      headers.set(
        "Content-Disposition",
        `attachment; filename="movie-kitonga-${fileId}.mp4"`
      );
    }

    return new NextResponse(upstreamRes.body, {
      status: upstreamRes.status,
      headers,
    });
  } catch {
    return NextResponse.json({ error: "Error streaming video" }, { status: 500 });
  }
}
