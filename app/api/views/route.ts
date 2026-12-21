import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

const STATS_KEY = "movie_kitonga_stats_v2.json";

type MovieStats = {
  displayViews: number;
  displayLikes: number;
  realViews: number;
  realLikes: number;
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

function emptyStats(): MovieStats {
  return { displayViews: 1, displayLikes: 0, realViews: 0, realLikes: 0 };
}

function normalizeMap(raw: unknown): StatsMap {
  if (!raw || typeof raw !== "object") return {};
  const out: StatsMap = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      out[k] = {
        displayViews: Math.max(1, Math.floor(Number(o.displayViews ?? o.views ?? 1) || 1)),
        displayLikes: Math.max(0, Math.floor(Number(o.displayLikes ?? o.likes ?? 0) || 0)),
        realViews: Math.max(0, Math.floor(Number(o.realViews ?? 0) || 0)),
        realLikes: Math.max(0, Math.floor(Number(o.realLikes ?? 0) || 0)),
      };
    }
  }
  return out;
}

async function readStats(): Promise<StatsMap> {
  const { kv, r2 } = await getBindings();
  if (kv?.get) {
    try {
      const data = await kv.get<unknown>(STATS_KEY, "json");
      if (data) {
        const clean = normalizeMap(data);
        Object.assign(memoryStats, clean);
        return { ...memoryStats };
      }
    } catch {}
  }
  if (r2?.get) {
    try {
      const obj = await r2.get(STATS_KEY);
      if (obj) {
        const data = await obj.json<unknown>();
        const clean = normalizeMap(data);
        Object.assign(memoryStats, clean);
        return { ...memoryStats };
      }
    } catch {}
  }
  return { ...memoryStats };
}

async function writeStats(map: StatsMap) {
  Object.assign(memoryStats, map);
  const { kv, r2 } = await getBindings();
  const raw = JSON.stringify(map);
  if (kv?.put) {
    await kv.put(STATS_KEY, raw);
    return;
  }
  if (r2?.put) {
    await r2.put(STATS_KEY, raw, {
      httpMetadata: { contentType: "application/json" },
    });
  }
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("movieId")?.trim();
  const map = await readStats();

  if (!id) {
    return NextResponse.json({ ok: true, stats: map });
  }

  const cur = map[id] ?? emptyStats();
  return NextResponse.json({
    ok: true,
    movieId: id,
    views: cur.displayViews,
    likes: cur.displayLikes,
    realViews: cur.realViews,
    realLikes: cur.realLikes,
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    movieId?: string | number;
    action?: "real_view" | "real_like" | "real_unlike" | "auto_view" | "auto_like";
    delta?: number;
  };

  const id = String(body.movieId ?? "").trim();
  const action = body.action;
  if (!id || !action) {
    return NextResponse.json({ ok: false, error: "Missing movieId or action" }, { status: 400 });
  }

  const delta = Math.max(1, Math.min(3, Math.floor(body.delta ?? 1)));
  const map = await readStats();
  const cur: MovieStats = { ...(map[id] ?? emptyStats()) };

  if (action === "real_view") {
    cur.realViews += 1;
    cur.displayViews += 1;
  } else if (action === "real_like") {
    cur.realLikes += 1;
    cur.displayLikes += 1;
  } else if (action === "real_unlike") {
    cur.realLikes = Math.max(0, cur.realLikes - 1);
    cur.displayLikes = Math.max(0, cur.displayLikes - 1);
  } else if (action === "auto_view") {
    cur.displayViews += delta; // Haigusi realViews
  } else if (action === "auto_like") {
    cur.displayLikes += delta; // Haigusi realLikes
  } else {
    return NextResponse.json({ ok: false, error: "Invalid action" }, { status: 400 });
  }

  map[id] = cur;
  await writeStats(map);

  return NextResponse.json({
    ok: true,
    movieId: id,
    views: cur.displayViews,
    likes: cur.displayLikes,
    realViews: cur.realViews,
    realLikes: cur.realLikes,
  });
}
