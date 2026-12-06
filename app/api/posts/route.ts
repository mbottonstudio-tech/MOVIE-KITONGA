import { NextResponse } from "next/server";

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
    return NextResponse.json({ posts }, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Hitilafu ya kusoma machapisho";
    return NextResponse.json({ error: message, posts: [] }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const current = await readPostsFromStore();

    if (Array.isArray(body?.posts)) {
      await writePostsToStore(body.posts);
      return NextResponse.json({ posts: body.posts }, { status: 200 });
    }

    if (body?.post && typeof body.post === "object") {
      const incoming: AdminPost = body.post;
      const existsIndex = current.findIndex((p) => p.id === incoming.id);
      const next =
        existsIndex >= 0
          ? current.map((p, i) => (i === existsIndex ? incoming : p))
          : [incoming, ...current];

      await writePostsToStore(next);
      return NextResponse.json({ post: incoming, posts: next }, { status: 201 });
    }

    return NextResponse.json(
      { error: "Muundo wa data si sahihi" },
      { status: 400 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Imeshindwa kuhifadhi chapisho";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { error: "ID ya chapisho inahitajika" },
        { status: 400 }
      );
    }

    const current = await readPostsFromStore();
    const next = current.filter((p) => p.id !== id);
    await writePostsToStore(next);

    return NextResponse.json({ deletedId: id, posts: next }, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Imeshindwa kufuta chapisho";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
