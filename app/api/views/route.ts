import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

const STATS_KEY = "movie_kitonga_stats_v3.json";

type MovieStats = {
  displayViews: number;
  displayLikes: number;
  realViews: number;
  realLikes: number;
  updatedAt: number;
};

type StatsMap = Record<string, MovieStats>;
const memoryStats: StatsMap = {};

type KVLike = {
  get: <T = unknown>(key: string, type?: "json") => Promise<T | null>;
  put: (key: string, value: string) => Promise<void>;
};

type R2ObjectBodyLike = {
  json: <T = unknown>() => Promise<T>;
};

type R2Like = {
  get: (key: string) => Promise<R2ObjectBodyLike | null>;
  put: (
    key: string,
    value: string,
    opts?: { httpMetadata?: { contentType?: string } }
  ) => Promise<unknown>;
};

function normalizeId(raw: unknown): string {
  return String(raw ?? "").trim().toLowerCase();
}

async function getBindings() {
  let env: Record<string, unknown> = {};
  try {
    const ctx = await getCloudflareContext({ async: true });
    env = (ctx?.env || {}) as Record<string, unknown>;
  } catch {
    try {
      const ctx = getCloudflareContext();
      env = (ctx?.env || {}) as Record<string, unknown>;
    } catch {}
  }

  const kv = (env.MOVIE_KITONGA_KV || env.POSTS_KV) as KVLike | undefined;
  const r2 = env.NEXT_INC_CACHE_R2_BUCKET as R2Like | undefined;
  return { kv, r2 };
}

function emptyStats(now = Date.now()): MovieStats {
  return {
    displayViews: 1,
    displayLikes: 0,
    realViews: 0,
    realLikes: 0,
    updatedAt: now,
  };
}

function normalizeMap(raw: unknown): StatsMap {
  if (!raw || typeof raw !== "object") return {};
  const out: StatsMap = {};
  const now = Date.now();
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const normKey = normalizeId(k);
    if (!normKey || !v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    out[normKey] = {
      displayViews: Math.max(1, Math.floor(Number(o.displayViews ?? 1) || 1)),
      displayLikes: Math.max(0, Math.floor(Number(o.displayLikes ?? 0) || 0)),
      realViews: Math.max(0, Math.floor(Number(o.realViews ?? 0) || 0)),
      realLikes: Math.max(0, Math.floor(Number(o.realLikes ?? 0) || 0)),
      updatedAt: Number(o.updatedAt) || now,
    };
  }
  return out;
}

async function readStats(): Promise<{ map: StatsMap; storage: "kv" | "r2" | "memory" }> {
  const { kv, r2 } = await getBindings();
  if (kv?.get) {
    try {
      const data = await kv.get<unknown>(STATS_KEY, "json");
      if (data) {
        const clean = normalizeMap(data);
        Object.assign(memoryStats, clean);
        return { map: { ...memoryStats }, storage: "kv" };
      }
      return { map: { ...memoryStats }, storage: "kv" };
    } catch {}
  }
  if (r2?.get) {
    try {
      const obj = await r2.get(STATS_KEY);
      if (obj) {
        const data = await obj.json<unknown>();
        const clean = normalizeMap(data);
        Object.assign(memoryStats, clean);
        return { map: { ...memoryStats }, storage: "r2" };
      }
      return { map: { ...memoryStats }, storage: "r2" };
    } catch {}
  }
  return { map: { ...memoryStats }, storage: "memory" };
}

async function writeStats(map: StatsMap): Promise<"kv" | "r2" | "memory"> {
  Object.assign(memoryStats, map);
  const { kv, r2 } = await getBindings();
  const raw = JSON.stringify(map);
  if (kv?.put) {
    await kv.put(STATS_KEY, raw);
    return "kv";
  }
  if (r2?.put) {
    await r2.put(STATS_KEY, raw, {
      httpMetadata: { contentType: "application/json" },
    });
    return "r2";
  }
  return "memory";
}

// Ukuzaji wa taratibu kwa dunia nzima kulingana na muda uliopita (hata bila mtu kubofya)
function applyOrganicDrift(cur: MovieStats, now: number): { stats: MovieStats; changed: boolean } {
  const elapsedSec = Math.max(0, Math.floor((now - (cur.updatedAt || now)) / 1000));
  if (elapsedSec < 45) return { stats: cur, changed: false };

  // +1 view kila sekunde 45, +1 like kila sekunde 90 (bila kikomo)
  const addViews = Math.min(5, Math.floor(elapsedSec / 45));
  const addLikes = Math.min(3, Math.floor(elapsedSec / 90));

  if (addViews <= 0 && addLikes <= 0) return { stats: cur, changed: false };

  return {
    changed: true,
    stats: {
      ...cur,
      displayViews: Math.max(1, cur.displayViews + addViews),
      displayLikes: cur.displayLikes + addLikes,
      updatedAt: now,
    },
  };
}

export async function GET(req: Request) {
  const id = normalizeId(new URL(req.url).searchParams.get("movieId"));
  const { map, storage } = await readStats();
  const now = Date.now();
  let mutated = false;

  if (!id) {
    for (const key of Object.keys(map)) {
      const drifted = applyOrganicDrift(map[key], now);
      if (drifted.changed) {
        map[key] = drifted.stats;
        mutated = true;
      }
    }
    if (mutated) await writeStats(map);
    return NextResponse.json({ ok: true, storage, stats: map });
  }

  const base = map[id] ?? emptyStats(now);
  const drifted = applyOrganicDrift(base, now);
  map[id] = drifted.stats;
  if (!base.updatedAt || drifted.changed) {
    await writeStats(map);
  }

  return NextResponse.json({
    ok: true,
    storage,
    movieId: id,
    views: drifted.stats.displayViews,
    likes: drifted.stats.displayLikes,
    realViews: drifted.stats.realViews,
    realLikes: drifted.stats.realLikes,
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    movieId?: string | number;
    action?: "real_view" | "real_like" | "real_unlike" | "auto_view" | "auto_like";
    delta?: number;
  };

  const id = normalizeId(body.movieId);
  const action = body.action;
  if (!id || !action) {
    return NextResponse.json({ ok: false, error: "Missing movieId or action" }, { status: 400 });
  }

  const now = Date.now();
  const step = Math.max(1, Math.min(3, Math.floor(Number(body.delta ?? 1) || 1)));
  const { map } = await readStats();
  const existing = map[id] ?? emptyStats(now);
  const cur: MovieStats = { ...applyOrganicDrift(existing, now).stats };

  if (action === "real_view") {
    cur.realViews += 1;
    cur.displayViews = Math.max(1, cur.displayViews + 1);
  } else if (action === "real_like") {
    cur.realLikes += 1;
    cur.displayLikes += 1;
  } else if (action === "real_unlike") {
    cur.realLikes = Math.max(0, cur.realLikes - 1);
  } else if (action === "auto_view") {
    cur.displayViews = Math.max(1, cur.displayViews + step);
  } else if (action === "auto_like") {
    cur.displayLikes += step;
  } else {
    return NextResponse.json({ ok: false, error: "Invalid action" }, { status: 400 });
  }

  cur.updatedAt = now;
  map[id] = cur;
  const storage = await writeStats(map);

  return NextResponse.json({
    ok: true,
    storage,
    movieId: id,
    views: cur.displayViews,
    likes: cur.displayLikes,
    realViews: cur.realViews,
    realLikes: cur.realLikes,
  });
}
