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
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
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

function parsePostsResult(result: unknown): AdminPost[] {
  if (!result) return [];
  try {
    const parsed = typeof result === "string" ? JSON.parse(result) : result;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function readPostsFromStore(): Promise<{
  posts: AdminPost[];
  persistent: boolean;
  warning?: string;
}> {
  if (!hasRedisEnv()) {
    return {
      posts: getMemoryFallback(),
      persistent: false,
      warning: "Upstash Redis haikusanidiwa; inatumia hifadhi ya muda.",
    };
  }

  try {
    const result = await runUpstashCommand(["GET", POSTS_KEY]);
    const posts = parsePostsResult(result);
    globalForPosts.__kitongaPostsFallback = posts;
    return { posts, persistent: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Hitilafu ya kusoma Upstash Redis";
    return {
      posts: getMemoryFallback(),
      persistent: false,
      warning: message,
    };
  }
}

async function writePostsToStore(posts: AdminPost[]): Promise<{
  persistent: boolean;
  warning?: string;
}> {
  globalForPosts.__kitongaPostsFallback = posts;

  if (!hasRedisEnv()) {
    return {
      persistent: false,
      warning: "Upstash Redis haikusanidiwa; mabadiliko yapo kwenye kumbukumbu ya muda.",
    };
  }

  try {
    await runUpstashCommand(["SET", POSTS_KEY, JSON.stringify(posts)]);
    return { persistent: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Hitilafu ya kuandika Upstash Redis";
    return {
      persistent: false,
      warning: message,
    };
  }
}

export async function GET() {
  const store = await readPostsFromStore();
  return NextResponse.json(
    {
      posts: store.posts,
      persistent: store.persistent,
      ...(store.warning ? { warning: store.warning } : {}),
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const currentStore = await readPostsFromStore();
    const current = currentStore.posts;

    if (Array.isArray(body?.posts)) {
      const sanitizedPosts = body.posts.filter(
        (item: unknown): item is AdminPost =>
          Boolean(item && typeof item === "object")
      );
      const writeStatus = await writePostsToStore(sanitizedPosts);
      return NextResponse.json(
        {
          posts: sanitizedPosts,
          persistent: writeStatus.persistent,
          ...(writeStatus.warning ? { warning: writeStatus.warning } : {}),
        },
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

      const writeStatus = await writePostsToStore(next);
      return NextResponse.json(
        {
          post: incoming,
          posts: next,
          persistent: writeStatus.persistent,
          ...(writeStatus.warning ? { warning: writeStatus.warning } : {}),
        },
        { status: 201, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: "Muundo wa data si sahihi" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Imeshindwa kusoma ombi la POST";
    return NextResponse.json(
      { error: message },
      { status: 400, headers: NO_STORE_HEADERS }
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

    const currentStore = await readPostsFromStore();
    const next = currentStore.posts.filter((p) => String(p.id) !== String(id));
    const writeStatus = await writePostsToStore(next);

    return NextResponse.json(
      {
        deletedId: id,
        posts: next,
        persistent: writeStatus.persistent,
        ...(writeStatus.warning ? { warning: writeStatus.warning } : {}),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Imeshindwa kufuta chapisho";
    return NextResponse.json(
      { error: message },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}
