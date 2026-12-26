import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type KVNamespaceLike = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
};

type StatEntry = {
  realViews: number;
  realLikes: number;
  displayViews: number;
  displayLikes: number;
};

type ViewsPayload = {
  movieId?: string;
  action?: "real_view" | "real_like" | "real_unlike";
  delta?: number;
  visitorKey?: string;
};

const STATS_KEY = "MK_ENGAGEMENT_STATS_V1";

function getKV(): KVNamespaceLike | null {
  try {
    const ctx = getCloudflareContext();
    const env = ctx?.env as Record<string, unknown> | undefined;
    return (env?.MK_KV as KVNamespaceLike | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function GET() {
  const kv = getKV();
  if (!kv) {
    return NextResponse.json({ stats: {} });
  }
  const raw = await kv.get(STATS_KEY);
  const stats = raw ? (JSON.parse(raw) as Record<string, StatEntry>) : {};
  return NextResponse.json({ stats });
}

export async function POST(req: NextRequest) {
  const kv = getKV();
  if (!kv) {
    return NextResponse.json({ error: "MK_KV binding missing" }, { status: 500 });
  }

  const body = (await req.json().catch(() => ({}))) as ViewsPayload;
  const movieId = String(body.movieId || "").trim().toLowerCase();
  const action = body.action || "real_view";
  const delta = Math.max(1, Math.min(10, Number(body.delta || 1) || 1));

  if (!movieId) {
    return NextResponse.json({ error: "movieId required" }, { status: 400 });
  }

  const raw = await kv.get(STATS_KEY);
  const stats: Record<string, StatEntry> = raw ? JSON.parse(raw) : {};
  const current: StatEntry = stats[movieId] || {
    realViews: 0,
    realLikes: 0,
    displayViews: 0,
    displayLikes: 0,
  };

  if (action === "real_view") {
    current.realViews += delta;
  } else if (action === "real_like") {
    current.realLikes += delta;
  } else if (action === "real_unlike") {
    current.realLikes = Math.max(0, current.realLikes - delta);
  }

  current.displayViews = current.realViews;
  current.displayLikes = current.realLikes;
  stats[movieId] = current;

  await kv.put(STATS_KEY, JSON.stringify(stats));

  return NextResponse.json(current);
}
