import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

type StatsRecord = {
  realViews: number;
  realLikes: number;
  autoViews: number;
  autoLikes: number;
  updatedAt: number;
};

type KvLike = {
  get: (key: string, type?: "json") => Promise<StatsRecord | null>;
  put: (key: string, value: string) => Promise<void>;
  list: (options?: { prefix?: string }) => Promise<{ keys: { name: string }[] }>;
};

const MEMORY_STORE = new Map<string, StatsRecord>();
const KEY_PREFIX = "stats:";

function normalizeMovieId(raw: unknown): string {
  return String(raw ?? "").trim().toLowerCase();
}

async function getKv(): Promise<KvLike | null> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    const env = ctx.env as Record<string, unknown>;
    return (env.VIEWS_KV ||
      env.MOVIE_KITONGA_KV ||
      env.KV ||
      null) as KvLike | null;
  } catch {
    return null;
  }
}

function defaultRecord(): StatsRecord {
  return {
    realViews: 0,
    realLikes: 0,
    autoViews: 1,
    autoLikes: 0,
    updatedAt: Date.now(),
  };
}

async function readRecord(kv: KvLike | null, id: string): Promise<StatsRecord> {
  const key = `${KEY_PREFIX}${id}`;
  if (kv) {
    try {
      const saved = await kv.get(key, "json");
      if (saved && typeof saved === "object") {
        return {
          realViews: Math.max(0, Number(saved.realViews ?? 0) || 0),
          realLikes: Math.max(0, Number(saved.realLikes ?? 0) || 0),
          autoViews: Math.max(1, Number(saved.autoViews ?? 1) || 1),
          autoLikes: Math.max(0, Number(saved.autoLikes ?? 0) || 0),
          updatedAt: Number(saved.updatedAt ?? Date.now()) || Date.now(),
        };
      }
    } catch {}
  }
  return MEMORY_STORE.get(key) || defaultRecord();
}

async function writeRecord(
  kv: KvLike | null,
  id: string,
  record: StatsRecord
): Promise<void> {
  const key = `${KEY_PREFIX}${id}`;
  MEMORY_STORE.set(key, record);
  if (kv) {
    try {
      await kv.put(key, JSON.stringify(record));
    } catch {}
  }
}

function formatPayload(rec: StatsRecord) {
  const views = rec.realViews + rec.autoViews;
  const likes = rec.realLikes + rec.autoLikes;
  return {
    views,
    likes,
    realViews: rec.realViews,
    realLikes: rec.realLikes,
    autoViews: rec.autoViews,
    autoLikes: rec.autoLikes,
    displayViews: views,
    displayLikes: likes,
  };
}

export async function GET(req: NextRequest) {
  const kv = await getKv();
  const movieId = normalizeMovieId(req.nextUrl.searchParams.get("movieId"));

  if (movieId) {
    const rec = await readRecord(kv, movieId);
    return NextResponse.json(formatPayload(rec), {
      headers: { "Cache-Control": "no-store" },
    });
  }

  const stats: Record<string, ReturnType<typeof formatPayload>> = {};
  if (kv) {
    try {
      const listed = await kv.list({ prefix: KEY_PREFIX });
      for (const item of listed.keys) {
        const id = item.name.slice(KEY_PREFIX.length);
        const rec = await readRecord(kv, id);
        stats[id] = formatPayload(rec);
      }
    } catch {}
  }

  for (const [key, rec] of MEMORY_STORE.entries()) {
    const id = key.slice(KEY_PREFIX.length);
    if (!stats[id]) stats[id] = formatPayload(rec);
  }

  return NextResponse.json(
    { stats, storage: kv ? "cloudflare-kv" : "memory" },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const kv = await getKv();
  const body = (await req.json().catch(() => ({}))) as {
    movieId?: string;
    action?: "real_view" | "real_like" | "real_unlike" | "auto_view" | "auto_like";
    delta?: number;
  };

  const movieId = normalizeMovieId(body.movieId);
  if (!movieId) {
    return NextResponse.json({ error: "movieId is required" }, { status: 400 });
  }

  const delta = Math.max(1, Math.min(5, Math.floor(Number(body.delta ?? 1) || 1)));
  const rec = await readRecord(kv, movieId);

  switch (body.action) {
    case "real_view":
      rec.realViews += 1;
      break;
    case "real_like":
      rec.realLikes += 1;
      break;
    case "real_unlike":
      rec.realLikes = Math.max(0, rec.realLikes - 1);
      break;
    case "auto_view":
      rec.autoViews += delta;
      break;
    case "auto_like":
      rec.autoLikes += delta;
      break;
    default:
      rec.realViews += 1;
      break;
  }

  rec.updatedAt = Date.now();
  await writeRecord(kv, movieId, rec);

  return NextResponse.json(formatPayload(rec), {
    headers: { "Cache-Control": "no-store" },
  });
}
