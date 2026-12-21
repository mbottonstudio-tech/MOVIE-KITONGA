import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

const VIEWS_KEY = "movie_kitonga_views_v1.json";
const memoryViews: Record<string, number> = {};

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

async function readMap(): Promise<Record<string, number>> {
  const { kv, r2 } = await getBindings();

  if (kv?.get) {
    try {
      const data = await kv.get<Record<string, number>>(VIEWS_KEY, "json");
      if (data && typeof data === "object") {
        Object.assign(memoryViews, data);
        return { ...memoryViews };
      }
    } catch {}
  }

  if (r2?.get) {
    try {
      const obj = await r2.get(VIEWS_KEY);
      if (obj) {
        const data = await obj.json<Record<string, number>>();
        if (data && typeof data === "object") {
          Object.assign(memoryViews, data);
          return { ...memoryViews };
        }
      }
    } catch {}
  }

  return { ...memoryViews };
}

async function writeMap(map: Record<string, number>) {
  Object.assign(memoryViews, map);
  const { kv, r2 } = await getBindings();
  const raw = JSON.stringify(map);

  if (kv?.put) {
    await kv.put(VIEWS_KEY, raw);
    return;
  }

  if (r2?.put) {
    await r2.put(VIEWS_KEY, raw, {
      httpMetadata: { contentType: "application/json" },
    });
  }
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("movieId")?.trim();
  if (!id) {
    return NextResponse.json({ ok: true, views: 1 });
  }

  const map = await readMap();
  const views = Math.max(1, Math.floor(map[id] ?? 1));
  return NextResponse.json({ ok: true, movieId: id, views });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    movieId?: string | number;
    delta?: number;
  };
  const id = String(body.movieId ?? "").trim();

  if (!id) {
    return NextResponse.json(
      { ok: false, error: "Missing movieId" },
      { status: 400 }
    );
  }

  const delta = Math.max(1, Math.min(3, Math.floor(body.delta ?? 1)));
  const map = await readMap();

  // Mara ya kwanza kabisa: 1. Baada ya hapo: +1 mdogo mdogo.
  const current =
    map[id] === undefined ? 1 : Math.max(1, Math.floor(map[id])) + delta;

  map[id] = current;
  await writeMap(map);

  return NextResponse.json({ ok: true, movieId: id, views: current });
}
