import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

interface EngagementRecord {
  realViews: number;
  realLikes: number;
  autoViews: number;
  autoLikes: number;
  postedAt?: number;
}

interface KVNamespaceLike {
  get: (
    key: string,
    type?: "json" | "text"
  ) => Promise<EngagementRecord | string | null>;
  put: (
    key: string,
    value: string,
    opts?: { expirationTtl?: number }
  ) => Promise<void>;
}

function getKV(req: NextRequest): KVNamespaceLike | undefined {
  try {
    const ctx = getCloudflareContext({ async: false }) as unknown as {
      env?: Record<string, unknown>;
    };
    const kv =
      ctx?.env?.MOVIE_KITONGA_KV ||
      ctx?.env?.VIEWS_KV ||
      ctx?.env?.ENGAGEMENT_KV;
    if (kv) return kv as KVNamespaceLike;
  } catch {}

  const env = (req as unknown as { env?: Record<string, unknown> }).env;
  const g = globalThis as unknown as Record<string, unknown>;
  return (
    env?.MOVIE_KITONGA_KV ||
    env?.VIEWS_KV ||
    env?.ENGAGEMENT_KV ||
    g?.MOVIE_KITONGA_KV ||
    g?.VIEWS_KV
  ) as KVNamespaceLike | undefined;
}

function normalizeRecord(raw: unknown): EngagementRecord {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Partial<EngagementRecord>;
  return {
    realViews: Math.max(0, Number(obj.realViews ?? 0) || 0),
    realLikes: Math.max(0, Number(obj.realLikes ?? 0) || 0),
    autoViews: Math.max(0, Number(obj.autoViews ?? 0) || 0),
    autoLikes: Math.max(0, Number(obj.autoLikes ?? 0) || 0),
    postedAt:
      typeof obj.postedAt === "number" && Number.isFinite(obj.postedAt)
        ? obj.postedAt
        : undefined,
  };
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
  const raw = kv ? await kv.get(key, "json") : null;
  const stored =
    typeof raw === "string"
      ? normalizeRecord(JSON.parse(raw || "{}"))
      : normalizeRecord(raw);

  return NextResponse.json({
    views: stored.realViews + stored.autoViews,
    likes: stored.realLikes + stored.autoLikes,
    realViews: stored.realViews,
    realLikes: stored.realLikes,
    autoViews: stored.autoViews,
    autoLikes: stored.autoLikes,
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    movieId?: string;
    visitorKey?: string;
    action?: "real_view" | "real_like" | "real_unlike" | "auto_view" | "auto_like";
    delta?: number;
    postedAt?: number;
  };

  const movieId = String(body.movieId || "").trim().toLowerCase();
  if (!movieId) {
    return NextResponse.json({ error: "movieId required" }, { status: 400 });
  }

  const kv = getKV(req);
  const key = `eng:${movieId}`;
  const raw = kv ? await kv.get(key, "json") : null;
  const current =
    typeof raw === "string"
      ? normalizeRecord(JSON.parse(raw || "{}"))
      : normalizeRecord(raw);

  const next: EngagementRecord = {
    ...current,
    postedAt:
      current.postedAt ??
      (Number.isFinite(Number(body.postedAt)) && Number(body.postedAt) > 0
        ? Number(body.postedAt)
        : undefined),
  };

  const delta = Math.max(1, Math.min(5, Number(body.delta ?? 1) || 1));

  if (body.action === "real_view") {
    const vKey = body.visitorKey ? `seen:${movieId}:${body.visitorKey}` : "";
    const alreadySeen = kv && vKey ? await kv.get(vKey, "text") : null;
    if (!alreadySeen) {
      next.realViews += 1;
      if (kv && vKey) {
        await kv.put(vKey, "1", { expirationTtl: 1800 });
      }
    }
  } else if (body.action === "real_like") {
    next.realLikes += 1;
  } else if (body.action === "real_unlike") {
    next.realLikes = Math.max(0, next.realLikes - 1);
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
    kvConnected: Boolean(kv),
  });
}
