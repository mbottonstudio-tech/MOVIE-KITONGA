import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export type EpisodeItem = {
  id: string;
  title: string;
  url: string;
};

export type AdminPost = {
  id: string;
  title: string;
  season: string;
  year: string;
  access: "Free" | "VIP";
  status: "PUBLISHED" | "DRAFT";
  category: string;
  paymentLink: string;
  price: string;
  poster: string;
  videoUrl: string;
  teaserUrl: string;
  description: string;
  featuredTop: boolean;
  episodes: EpisodeItem[];
  createdAt: string;
};

const POSTS_KEY = "movie_kitonga_posts_v1";
const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

const globalForPosts = globalThis as unknown as {
  __kitongaPostsFallback?: AdminPost[];
};

function getMemoryFallback(): AdminPost[] {
  if (!globalForPosts.__kitongaPostsFallback) {
    globalForPosts.__kitongaPostsFallback = [];
  }
  return globalForPosts.__kitongaPostsFallback;
}

function hasRedisEnv(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
  );
}

async function runUpstashCommand(command: unknown[]): Promise<unknown> {
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL!.trim().replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!.trim();

  const res = await fetch(baseUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Hitilafu ya Upstash Redis (${res.status}): ${errText}`);
  }

  const data = await res.json();
  if (data?.error) {
    throw new Error(`Upstash error: ${data.error}`);
  }

  return data?.result;
}

async function readPostsFromStore(): Promise<AdminPost[]> {
  if (!hasRedisEnv()) {
    return getMemoryFallback();
  }

  const result = await runUpstashCommand(["GET", POSTS_KEY]);
  if (!result) return [];

  try {
    const parsed = typeof result === "string" ? JSON.parse(result) : result;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writePostsToStore(posts: AdminPost[]): Promise<void> {
  if (!hasRedisEnv()) {
    globalForPosts.__kitongaPostsFallback = posts;
    return;
  }

  await runUpstashCommand(["SET", POSTS_KEY, JSON.stringify(posts)]);
}

export async function GET() {
  try {
    const posts = await readPostsFromStore();
    return NextResponse.json(
      {
        posts,
        persistent: hasRedisEnv(),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Hitilafu ya kusoma machapisho";
    return NextResponse.json(
      { error: message, posts: [] },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const current = await readPostsFromStore();

    if (Array.isArray(body?.posts)) {
      await writePostsToStore(body.posts);
      return NextResponse.json(
        { posts: body.posts, persistent: hasRedisEnv() },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    if (body?.post && typeof body.post === "object") {
      const incoming: AdminPost = {
        ...(body.post as AdminPost),
        id: String((body.post as AdminPost).id ?? Date.now()),
      };
      const existsIndex = current.findIndex(
        (p) => String(p.id) === String(incoming.id)
      );
      const next =
        existsIndex >= 0
          ? current.map((p, i) => (i === existsIndex ? incoming : p))
          : [incoming, ...current];

      await writePostsToStore(next);
      return NextResponse.json(
        { post: incoming, posts: next, persistent: hasRedisEnv() },
        { status: 201, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: "Muundo wa data si sahihi" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Imeshindwa kuhifadhi chapisho";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { error: "ID ya chapisho inahitajika" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const current = await readPostsFromStore();
    const next = current.filter((p) => String(p.id) !== String(id));
    await writePostsToStore(next);

    return NextResponse.json(
      { deletedId: id, posts: next, persistent: hasRedisEnv() },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Imeshindwa kufuta chapisho";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
