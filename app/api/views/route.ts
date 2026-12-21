import { NextRequest, NextResponse } from "next/server";

interface EngagementRecord {
  realViews: number;
  realLikes: number;
  autoViews: number;
  autoLikes: number;
  postedAt?: number;
}

function getKV(req: NextRequest) {
  const env = (req as unknown as { env?: Record<string, unknown> }).env;
  const g = globalThis as unknown as Record<string, unknown>;
  return (env?.VIEWS_KV || env?.ENGAGEMENT_KV || g?.VIEWS_KV) as
    | {
        get: (key: string, type?: "json") => Promise<EngagementRecord | null>;
        put: (key: string, value: string, opts?: { expirationTtl?: number }) => Promise<void>;
      }
    | undefined;
}

export async function GET(req: NextRequest) {
  const movieId = (req.nextUrl.searchParams.get("movieId") || "")
    .trim()
    .toLowerCase();

  if (!movieId) {
    return NextResponse.json({
      views: 0,
      likes: 0,
      realViews: 0,
      realLikes: 0,
      autoViews: 0,
      autoLikes: 0,
    });
  }

  const kv = getKV(req);
  const key = `eng:${movieId}`;
  const stored = kv ? await kv.get(key, "json") : null;

  const realViews = Math.max(0, Number(stored?.realViews ?? 0) || 0);
  const realLikes = Math.max(0, Number(stored?.realLikes ?? 0) || 0);
  const autoViews = Math.max(0, Number(stored?.autoViews ?? 0) || 0);
  const autoLikes = Math.max(0, Number(stored?.autoLikes ?? 0) || 0);

  return NextResponse.json({
    views: realViews + autoViews,
    likes: realLikes + autoLikes,
    realViews,
    realLikes,
    autoViews,
    autoLikes,
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    movieId?: string;
    visitorKey?: string;
    action?: "real_view" | "real_like" | "auto_view" | "auto_like";
    delta?: number;
  };

  const movieId = String(body.movieId || "").trim().toLowerCase();
  if (!movieId) {
    return NextResponse.json({ error: "movieId required" }, { status: 400 });
  }

  const kv = getKV(req);
  const key = `eng:${movieId}`;
  const current = (kv ? await kv.get(key, "json") : null) || {
    realViews: 0,
    realLikes: 0,
    autoViews: 0,
    autoLikes: 0,
  };

  const next: EngagementRecord = {
    realViews: Math.max(0, Number(current.realViews ?? 0) || 0),
    realLikes: Math.max(0, Number(current.realLikes ?? 0) || 0),
    autoViews: Math.max(0, Number(current.autoViews ?? 0) || 0),
    autoLikes: Math.max(0, Number(current.autoLikes ?? 0) || 0),
    postedAt: current.postedAt,
  };

  const delta = Math.max(1, Math.min(5, Number(body.delta ?? 1) || 1));

  if (body.action === "real_view") {
    const vKey = body.visitorKey
      ? `seen:${movieId}:${body.visitorKey}`
      : "";
    const alreadySeen = kv && vKey ? await kv.get(vKey) : null;
    if (!alreadySeen) {
      next.realViews += 1;
      if (kv && vKey) {
        await kv.put(vKey, "1", { expirationTtl: 1800 }); // dakika 30
      }
    }
  } else if (body.action === "real_like") {
    next.realLikes += 1;
  } else if (body.action === "auto_view") {
    next.autoViews += delta;
  } else if (body.action === "auto_like") {
    next.autoLikes += delta;
  }

  if (kv) {
    await kv.put(key, JSON.stringify(next));
  }

  return NextResponse.json({
    views: next.realViews + next.autoViews,
    likes: next.realLikes + next.autoLikes,
    realViews: next.realViews,
    realLikes: next.realLikes,
    autoViews: next.autoViews,
    autoLikes: next.autoLikes,
  });
}
