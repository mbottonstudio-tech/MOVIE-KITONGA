import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

type DailyBucket = {
  views: number;
  likes: number;
};

type StatsRecord = {
  realViews: number;
  realLikes: number;
  autoViews: number;
  autoLikes: number;
  daily: Record<string, DailyBucket>;
  updatedAt: number;
};

type KvLike = {
  get: (key: string, type?: "json") => Promise<StatsRecord | null>;
  put: (key: string, value: string) => Promise<void>;
  list: (options?: { prefix?: string }) => Promise<{ keys: { name: string }[] }>;
};

type AnalyticsPeriod = "all" | "day" | "week" | "month";

const MEMORY_STORE = new Map<string, StatsRecord>();
const KEY_PREFIX = "stats:";
const MAX_DAILY_DAYS = 90;

function normalizeMovieId(raw: unknown): string {
  return String(raw ?? "").trim().toLowerCase();
}

function parsePeriod(raw: string | null): AnalyticsPeriod {
  const p = String(raw ?? "all").trim().toLowerCase();
  if (p === "day" || p === "24h" || p === "1d") return "day";
  if (p === "week" || p === "7d") return "week";
  if (p === "month" || p === "30d") return "month";
  return "all";
}

function getDateKey(ms = Date.now()): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function pruneDailyBuckets(
  daily: Record<string, DailyBucket>
): Record<string, DailyBucket> {
  const cutoffMs = Date.now() - MAX_DAILY_DAYS * 24 * 60 * 60 * 1000;
  const pruned: Record<string, DailyBucket> = {};
  for (const [dateKey, bucket] of Object.entries(daily)) {
    const parsed = Date.parse(`${dateKey}T00:00:00.000Z`);
    if (!Number.isNaN(parsed) && parsed >= cutoffMs) {
      pruned[dateKey] = {
        views: Math.max(0, Math.floor(Number(bucket?.views) || 0)),
        likes: Math.max(0, Math.floor(Number(bucket?.likes) || 0)),
      };
    }
  }
  return pruned;
}

function addDailyDelta(
  rec: StatsRecord,
  viewsDelta: number,
  likesDelta: number,
  nowMs = Date.now()
) {
  const dayKey = getDateKey(nowMs);
  const current = rec.daily[dayKey] || { views: 0, likes: 0 };
  rec.daily[dayKey] = {
    views: Math.max(0, current.views + viewsDelta),
    likes: Math.max(0, current.likes + likesDelta),
  };
  rec.daily = pruneDailyBuckets(rec.daily);
}

function sumBucketsForDays(
  daily: Record<string, DailyBucket>,
  days: number
): DailyBucket {
  const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
  let views = 0;
  let likes = 0;

  for (const [dateKey, bucket] of Object.entries(daily)) {
    const parsed = Date.parse(`${dateKey}T12:00:00.000Z`);
    if (!Number.isNaN(parsed) && parsed >= cutoffMs) {
      views += Math.max(0, Number(bucket?.views) || 0);
      likes += Math.max(0, Number(bucket?.likes) || 0);
    }
  }
  return { views, likes };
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
  const now = Date.now();
  const today = getDateKey(now);
  return {
    realViews: 0,
    realLikes: 0,
    autoViews: 1,
    autoLikes: 0,
    daily: { [today]: { views: 1, likes: 0 } },
    updatedAt: now,
  };
}

function sanitizeRecord(raw: Partial<StatsRecord>): StatsRecord {
  const realViews = Math.max(0, Math.floor(Number(raw.realViews ?? 0) || 0));
  const realLikes = Math.max(0, Math.floor(Number(raw.realLikes ?? 0) || 0));
  const autoViews = Math.max(1, Math.floor(Number(raw.autoViews ?? 1) || 1));
  const autoLikes = Math.max(0, Math.floor(Number(raw.autoLikes ?? 0) || 0));
  const updatedAt = Number(raw.updatedAt ?? Date.now()) || Date.now();

  let daily: Record<string, DailyBucket> = {};
  if (raw.daily && typeof raw.daily === "object") {
    for (const [k, v] of Object.entries(raw.daily)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v && typeof v === "object") {
        daily[k] = {
          views: Math.max(0, Math.floor(Number(v.views) || 0)),
          likes: Math.max(0, Math.floor(Number(v.likes) || 0)),
        };
      }
    }
    daily = pruneDailyBuckets(daily);
  } else {
    // Migration fallback for old KV entries without daily map
    const fallbackKey = getDateKey(updatedAt);
    daily[fallbackKey] = {
      views: realViews + autoViews,
      likes: realLikes + autoLikes,
    };
  }

  return { realViews, realLikes, autoViews, autoLikes, daily, updatedAt };
}

async function readRecord(kv: KvLike | null, id: string): Promise<StatsRecord> {
  const key = `${KEY_PREFIX}${id}`;
  if (kv) {
    try {
      const saved = await kv.get(key, "json");
      if (saved && typeof saved === "object") {
        return sanitizeRecord(saved);
      }
    } catch {}
  }
  const mem = MEMORY_STORE.get(key);
  return mem ? sanitizeRecord(mem) : defaultRecord();
}

async function writeRecord(
  kv: KvLike | null,
  id: string,
  record: StatsRecord
): Promise<void> {
  const key = `${KEY_PREFIX}${id}`;
  const clean = sanitizeRecord(record);
  MEMORY_STORE.set(key, clean);
  if (kv) {
    try {
      await kv.put(key, JSON.stringify(clean));
    } catch {}
  }
}

function formatPayload(rec: StatsRecord, period: AnalyticsPeriod) {
  const allViews = rec.realViews + rec.autoViews;
  const allLikes = rec.realLikes + rec.autoLikes;

  const dayBucket = sumBucketsForDays(rec.daily, 1);
  const weekBucket = sumBucketsForDays(rec.daily, 7);
  const monthBucket = sumBucketsForDays(rec.daily, 30);

  const dailyArray = Object.entries(rec.daily)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, b]) => ({
      date,
      views: b.views,
      likes: b.likes,
    }));

  const periodViews =
    period === "day"
      ? dayBucket.views
      : period === "week"
      ? weekBucket.views
      : period === "month"
      ? monthBucket.views
      : allViews;

  const periodLikes =
    period === "day"
      ? dayBucket.likes
      : period === "week"
      ? weekBucket.likes
      : period === "month"
      ? monthBucket.likes
      : allLikes;

  return {
    views: periodViews,
    likes: periodLikes,
    realViews: rec.realViews,
    realLikes: rec.realLikes,
    autoViews: rec.autoViews,
    autoLikes: rec.autoLikes,
    displayViews: periodViews,
    displayLikes: periodLikes,
    dailyViews: dayBucket.views,
    weeklyViews: weekBucket.views,
    monthlyViews: monthBucket.views,
    dailyLikes: dayBucket.likes,
    weeklyLikes: weekBucket.likes,
    monthlyLikes: monthBucket.likes,
    daily: dailyArray,
    period,
    updatedAt: rec.updatedAt,
  };
}

export async function GET(req: NextRequest) {
  const kv = await getKv();
  const movieId = normalizeMovieId(req.nextUrl.searchParams.get("movieId"));
  const period = parsePeriod(req.nextUrl.searchParams.get("period"));

  if (movieId) {
    const rec = await readRecord(kv, movieId);
    return NextResponse.json(formatPayload(rec, period), {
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
        stats[id] = formatPayload(rec, period);
      }
    } catch {}
  }

  for (const [key, rec] of MEMORY_STORE.entries()) {
    const id = key.slice(KEY_PREFIX.length);
    if (!stats[id]) stats[id] = formatPayload(sanitizeRecord(rec), period);
  }

  return NextResponse.json(
    { stats, period, storage: kv ? "cloudflare-kv" : "memory" },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const kv = await getKv();
  const body = (await req.json().catch(() => ({}))) as {
    movieId?: string;
    action?:
      | "real_view"
      | "real_like"
      | "real_unlike"
      | "auto_view"
      | "auto_like";
    delta?: number;
  };

  const movieId = normalizeMovieId(body.movieId);
  if (!movieId) {
    return NextResponse.json({ error: "movieId is required" }, { status: 400 });
  }

  const delta = Math.max(
    1,
    Math.min(5, Math.floor(Number(body.delta ?? 1) || 1))
  );
  const rec = await readRecord(kv, movieId);
  const now = Date.now();

  switch (body.action) {
    case "real_view":
      rec.realViews += 1;
      addDailyDelta(rec, 1, 0, now);
      break;
    case "real_like":
      rec.realLikes += 1;
      addDailyDelta(rec, 0, 1, now);
      break;
    case "real_unlike":
      rec.realLikes = Math.max(0, rec.realLikes - 1);
      addDailyDelta(rec, 0, -1, now);
      break;
    case "auto_view":
      rec.autoViews += delta;
      addDailyDelta(rec, delta, 0, now);
      break;
    case "auto_like":
      rec.autoLikes += delta;
      addDailyDelta(rec, 0, delta, now);
      break;
    default:
      rec.realViews += 1;
      addDailyDelta(rec, 1, 0, now);
      break;
  }

  rec.updatedAt = now;
  await writeRecord(kv, movieId, rec);

  return NextResponse.json(formatPayload(rec, "all"), {
    headers: { "Cache-Control": "no-store" },
  });
}
