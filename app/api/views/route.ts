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
  list?: (opts?: { prefix?: string; limit?: number }) => Promise<{
    keys: Array<{ name: string }>;
  }>;
}

const INDEX_KEY = "eng:index";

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
  const obj =
    raw && typeof raw === "object" ? (raw as Partial<EngagementRecord>) : {};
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

function parseRecord(raw: EngagementRecord | string | null): EngagementRecord {
  if (!raw) return normalizeRecord(null);
  if (typeof raw === "string") {
    try {
      return normalizeRecord(JSON.parse(raw || "{}"));
    } catch {
      return normalizeRecord(null);
    }
  }
  return normalizeRecord(raw);
}

async function readIndexIds(kv: KVNamespaceLike): Promise<string[]> {
  const raw = await kv.get(INDEX_KEY, "text");
  if (!raw || typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((x) => String(x || "").trim().toLowerCase())
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function addIndexId(kv: KVNamespaceLike, movieId: string): Promise<void> {
  const current = await readIndexIds(kv);
  if (current.includes(movieId)) return;
  const next = [movieId, ...current].slice(0, 500);
  await kv.put(INDEX_KEY, JSON.stringify(next));
}

export async function GET(req: NextRequest) {
  const movieId = (req.nextUrl.searchParams.get("movieId") || "")
    .trim()
    .toLowerCase();

  const kv = getKV(req);

  if (movieId) {
    const key = `eng:${movieId}`;
    const raw = kv ? await kv.get(key, "json") : null;
    const stored = parseRecord(raw);

    return NextResponse.json({
      ok: true,
      storage: kv ? "kv" : "memory",
      views: stored.realViews + stored.autoViews,
      likes: stored.realLikes + stored.autoLikes,
      realViews: stored.realViews,
      realLikes: stored.realLikes,
      autoViews: stored.autoViews,
      autoLikes: stored.autoLikes,
    });
  }

  if (!kv) {
    return NextResponse.json({
      ok: true,
      storage: "none",
      stats: {},
    });
  }

  const ids = new Set<string>(await readIndexIds(kv));
  if (typeof kv.list === "function") {
    try {
      const listed = await kv.list({ prefix: "eng:", limit: 500 });
      for (const item of listed.keys || []) {
        if (item.name === INDEX_KEY) continue;
        const id = item.name.replace(/^eng:/, "").trim().toLowerCase();
        if (id) ids.add(id);
      }
    } catch {}
  }

  const stats: Record<
    string,
    {
      realViews: number;
      realLikes: number;
      displayViews: number;
      displayLikes: number;
    }
  > = {};

  for (const id of ids) {
    const raw = await kv.get(`eng:${id}`, "json");
    const rec = parseRecord(raw);
    stats[id] = {
      realViews: rec.realViews,
      realLikes: rec.realLikes,
      displayViews: rec.realViews + rec.autoViews,
      displayLikes: rec.realLikes + rec.autoLikes,
    };
  }

  return NextResponse.json({
    ok: true,
    storage: "kv",
    stats,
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
  const current = parseRecord(raw);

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
    await addIndexId(kv, movieId);
  }

  return NextResponse.json({
    ok: true,
    storage: kv ? "kv" : "none",
    views: next.realViews + next.autoViews,
    likes: next.realLikes + next.autoLikes,
    realViews: next.realViews,
    realLikes: next.realLikes,
    autoViews: next.autoViews,
    autoLikes: next.autoLikes,
    kvConnected: Boolean(kv),
  });
}
