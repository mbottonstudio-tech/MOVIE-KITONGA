import { NextRequest, NextResponse } from "next/server";

interface EngagementRecord {
  views: number;
  likes: number;
  postedAt?: number;
}

// Badilisha jina la binding kulingana na wrangler.toml / Cloudflare KV binding yako
function getKV(req: NextRequest) {
  const env = (req as unknown as { env?: Record<string, unknown> }).env;
  const g = globalThis as unknown as Record<string, unknown>;
  return (env?.VIEWS_KV || env?.ENGAGEMENT_KV || g?.VIEWS_KV) as
    | {
        get: (key: string, type?: "json") => Promise<EngagementRecord | null>;
        put: (key: string, value: string) => Promise<void>;
      }
    | undefined;
}

function calcTimeBonus(postedAt?: number) {
  if (!postedAt || !Number.isFinite(postedAt)) return { views: 0, likes: 0 };
  const elapsedSec = Math.max(0, Math.floor((Date.now() - postedAt) / 1000));
  const views = Math.floor((elapsedSec / 60) * 10); // 10 views/dakika
  const likes = Math.floor(Math.min(views * 0.35, (elapsedSec / 60) * 2));
  return { views, likes };
}

export async function GET(req: NextRequest) {
  const movieId = (req.nextUrl.searchParams.get("movieId") || "")
    .trim()
    .toLowerCase();
  const postedParam = Number(req.nextUrl.searchParams.get("postedAt") || "");

  if (!movieId) {
    return NextResponse.json({ views: 0, likes: 0 });
  }

  const kv = getKV(req);
  const key = `eng:${movieId}`;
  const stored = kv ? await kv.get(key, "json") : null;

  const baseViews = Math.max(0, Number(stored?.views ?? 0) || 0);
  const baseLikes = Math.max(0, Number(stored?.likes ?? 0) || 0);
  const postedAt =
    Number.isFinite(postedParam) && postedParam > 0
      ? postedParam
      : stored?.postedAt;

  const bonus = calcTimeBonus(postedAt);

  return NextResponse.json({
    views: baseViews + bonus.views,
    likes: baseLikes + bonus.likes,
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    movieId?: string;
    action?: "auto_view" | "auto_like" | "user_like";
    delta?: number;
    postedAt?: number;
  };

  const movieId = String(body.movieId || "").trim().toLowerCase();
  if (!movieId) {
    return NextResponse.json({ error: "movieId required" }, { status: 400 });
  }

  const delta = Math.max(1, Math.min(5, Number(body.delta ?? 1) || 1));
  const kv = getKV(req);
  const key = `eng:${movieId}`;
  const current = (kv ? await kv.get(key, "json") : null) || {
    views: 0,
    likes: 0,
  };

  const next: EngagementRecord = {
    views: Math.max(0, Number(current.views ?? 0) || 0),
    likes: Math.max(0, Number(current.likes ?? 0) || 0),
    postedAt:
      Number.isFinite(Number(body.postedAt)) && Number(body.postedAt) > 0
        ? Number(body.postedAt)
        : current.postedAt,
  };

  if (body.action === "auto_view") {
    next.views += delta;
  } else if (body.action === "auto_like" || body.action === "user_like") {
    next.likes += delta;
  }

  if (kv) {
    await kv.put(key, JSON.stringify(next));
  }

  const bonus = calcTimeBonus(next.postedAt);

  return NextResponse.json({
    views: next.views + bonus.views,
    likes: next.likes + bonus.likes,
  });
}
