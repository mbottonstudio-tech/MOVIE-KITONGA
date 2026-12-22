import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type StoredStats = {
  seedViews: number;
  seedLikes: number;
  realViews: number;
  realLikes: number;
  autoEpochMs: number;
  updatedAt: number;
};

type KvLike = {
  get: (key: string, type?: "json") => Promise<unknown>;
  put: (
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ) => Promise<void>;
  list: (options?: { prefix?: string }) => Promise<{ keys: { name: string }[] }>;
};

function hashMovieId(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) % 1_000_000_007;
  }
  return Math.abs(hash);
}

function getAutoProfile(movieId: string) {
  const h = hashMovieId(movieId.toLowerCase());
  const viewIntervalSec = 22 + (h % 74); // 22s .. 95s
  const likeEveryViews = 5 + ((h >> 4) % 9); // 5 .. 13
  return { viewIntervalMs: viewIntervalSec * 1000, likeEveryViews };
}

function computeGlobalAuto(movieId: string, epochMs: number, nowMs: number) {
  const { viewIntervalMs, likeEveryViews } = getAutoProfile(movieId);
  const elapsed = Math.max(0, nowMs - epochMs);
  const autoViews = 1 + Math.floor(elapsed / viewIntervalMs);
  const autoLikes = Math.floor(Math.max(0, autoViews - 1) / likeEveryViews);
  return { autoViews, autoLikes };
}

async function getKv(): Promise<KvLike | null> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    const env = ctx.env as Record<string, unknown>;
    return (env.VIEWS_KV || env.KV || null) as KvLike | null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const movieId = (req.nextUrl.searchParams.get("movieId") || "")
    .trim()
    .toLowerCase();
  const kv = await getKv();
  const nowMs = Date.now();

  const buildPayload = async (id: string) => {
    const key = `stats:${id}`;
    const raw = kv
      ? ((await kv.get(key, "json")) as Partial<StoredStats> | null)
      : null;

    const seedViews = Math.max(0, Number(raw?.seedViews ?? 0) || 0);
    const seedLikes = Math.max(0, Number(raw?.seedLikes ?? 0) || 0);
    const realViews = Math.max(0, Number(raw?.realViews ?? 0) || 0);
    const realLikes = Math.max(0, Number(raw?.realLikes ?? 0) || 0);

    const autoEpochMs =
      typeof raw?.autoEpochMs === "number" && raw.autoEpochMs > 0
        ? raw.autoEpochMs
        : nowMs;

    const { autoViews, autoLikes } = computeGlobalAuto(id, autoEpochMs, nowMs);

    const record: StoredStats = {
      seedViews,
      seedLikes,
      realViews,
      realLikes,
      autoEpochMs,
      updatedAt: nowMs,
    };

    // Hifadhi record ya kudumu mara ya kwanza ili autoEpochMs isibadilike kwa kila mtu
    if (kv && !raw) {
      await kv.put(key, JSON.stringify(record)).catch(() => {});
    }

    const totalViews = seedViews + realViews + autoViews;
    const totalLikes = seedLikes + realLikes + autoLikes;

    return {
      movieId: id,
      persisted: Boolean(kv),
      seedViews,
      seedLikes,
      realViews,
      realLikes,
      autoViews,
      autoLikes,
      views: totalViews,
      likes: totalLikes,
      displayViews: totalViews,
      displayLikes: totalLikes,
    };
  };

  if (movieId) {
    return NextResponse.json(await buildPayload(movieId), {
      headers: { "Cache-Control": "no-store" },
    });
  }

  const statsMap: Record<string, unknown> = {};
  if (kv) {
    const list = await kv.list({ prefix: "stats:" });
    for (const item of list.keys) {
      const id = item.name.replace(/^stats:/, "");
      statsMap[id] = await buildPayload(id);
    }
  }

  return NextResponse.json(
    { persisted: Boolean(kv), stats: statsMap },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    movieId?: string;
    action?: "real_view" | "real_like" | "real_unlike" | "set_seed";
    visitorKey?: string;
    seedViews?: number;
    seedLikes?: number;
  };

  const id = String(body.movieId || "").trim().toLowerCase();
  if (!id) {
    return NextResponse.json({ error: "movieId required" }, { status: 400 });
  }

  const kv = await getKv();
  if (!kv) {
    return NextResponse.json(
      { error: "KV binding (VIEWS_KV) missing; cannot persist globally" },
      { status: 500 }
    );
  }

  const nowMs = Date.now();
  const key = `stats:${id}`;
  const raw = (await kv.get(key, "json")) as Partial<StoredStats> | null;

  let seedViews = Math.max(0, Number(raw?.seedViews ?? 0) || 0);
  let seedLikes = Math.max(0, Number(raw?.seedLikes ?? 0) || 0);
  let realViews = Math.max(0, Number(raw?.realViews ?? 0) || 0);
  let realLikes = Math.max(0, Number(raw?.realLikes ?? 0) || 0);

  const autoEpochMs =
    typeof raw?.autoEpochMs === "number" && raw.autoEpochMs > 0
      ? raw.autoEpochMs
      : nowMs;

  if (body.action === "set_seed") {
    seedViews = Math.max(0, Number(body.seedViews ?? seedViews) || 0);
    seedLikes = Math.max(0, Number(body.seedLikes ?? seedLikes) || 0);
  } else if (body.action === "real_view") {
    const ip =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "";
    const vKey = String(body.visitorKey || ip || "anon");
    const lockKey = `seen:${id}:${vKey}`;
    const alreadySeen = await kv.get(lockKey);
    if (!alreadySeen) {
      realViews += 1;
      await kv.put(lockKey, "1", { expirationTtl: 1800 }).catch(() => {});
    }
  } else if (body.action === "real_like") {
    realLikes += 1;
  } else if (body.action === "real_unlike") {
    realLikes = Math.max(0, realLikes - 1);
  }

  const { autoViews, autoLikes } = computeGlobalAuto(id, autoEpochMs, nowMs);

  const record: StoredStats = {
    seedViews,
    seedLikes,
    realViews,
    realLikes,
    autoEpochMs,
    updatedAt: nowMs,
  };

  await kv.put(key, JSON.stringify(record));

  const totalViews = seedViews + realViews + autoViews;
  const totalLikes = seedLikes + realLikes + autoLikes;

  return NextResponse.json(
    {
      movieId: id,
      persisted: true,
      seedViews,
      seedLikes,
      realViews,
      realLikes,
      autoViews,
      autoLikes,
      views: totalViews,
      likes: totalLikes,
      displayViews: totalViews,
      displayLikes: totalLikes,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
