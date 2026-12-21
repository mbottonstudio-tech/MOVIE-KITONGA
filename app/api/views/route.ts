import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

const STATS_KEY = "movie_kitonga_stats_v1.json";

type MovieStats = { views: number; likes: number };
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

function normalizeMap(raw: unknown): StatsMap {
  if (!raw || typeof raw !== "object") return {};
  const out: StatsMap = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v && typeof v === "object") {
      const obj = v as Record<string, unknown>;
      out[k] = {
        views: Math.max(0, Math.floor(Number(obj.views) || 0)),
        likes: Math.max(0, Math.floor(Number(obj.likes) || 0)),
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
  const url = new URL(req.url);
  const id = url.searchParams.get("movieId")?.trim();
  const map = await readStats();

  if (!id) {
    return NextResponse.json({ ok: true, stats: map });
  }

  const current = map[id] ?? { views: 0, likes: 0 };
  return NextResponse.json({
    ok: true,
    movieId: id,
    views: current.views,
    likes: current.likes,
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    movieId?: string | number;
    action?: "view" | "like" | "unlike";
  };

  const id = String(body.movieId ?? "").trim();
  const action = body.action;

  if (!id || !action) {
    return NextResponse.json(
      { ok: false, error: "Missing movieId or action" },
      { status: 400 }
    );
  }

  const map = await readStats();
  const current: MovieStats = map[id] ?? { views: 0, likes: 0 };

  if (action === "view") {
    current.views += 1;
  } else if (action === "like") {
    current.likes += 1;
  } else if (action === "unlike") {
    current.likes = Math.max(0, current.likes - 1);
  } else {
    return NextResponse.json(
      { ok: false, error: "Invalid action" },
      { status: 400 }
    );
  }

  map[id] = current;
  await writeStats(map);

  return NextResponse.json({
    ok: true,
    movieId: id,
    views: current.views,
    likes: current.likes,
  });
}
