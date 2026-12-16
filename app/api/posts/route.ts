import { NextResponse } from "next/server";

export type PostRecord = Record<string, unknown> & {
  id?: string | number;
  title?: string;
  status?: string;
};

const KV_POSTS_KEY = "movie_kitonga_posts_v1";
const LEGACY_POSTS_URL = "https://media.moviekitonga.com/api/posts.php";

const memoryFallback = {
  posts: [] as PostRecord[],
};

type KvNamespaceLike = {
  get: (key: string, options?: { type?: "text" | "json" }) => Promise<unknown>;
  put: (key: string, value: string) => Promise<void>;
};

function isKvNamespace(value: unknown): value is KvNamespaceLike {
  return Boolean(
    value &&
      typeof value === "object" &&
      typeof (value as KvNamespaceLike).get === "function" &&
      typeof (value as KvNamespaceLike).put === "function"
  );
}

async function getPostsKv(): Promise<KvNamespaceLike | null> {
  const g = globalThis as Record<string, unknown>;

  if (isKvNamespace(g.MOVIE_KITONGA_KV)) return g.MOVIE_KITONGA_KV;
  if (isKvNamespace(g.POSTS_KV)) return g.POSTS_KV;
  if (isKvNamespace(g.KV)) return g.KV;

  const envObj = g.env;
  if (envObj && typeof envObj === "object") {
    const envRecord = envObj as Record<string, unknown>;
    if (isKvNamespace(envRecord.MOVIE_KITONGA_KV)) return envRecord.MOVIE_KITONGA_KV;
    if (isKvNamespace(envRecord.POSTS_KV)) return envRecord.POSTS_KV;
    if (isKvNamespace(envRecord.KV)) return envRecord.KV;
  }

  const processEnv = (globalThis as { process?: { env?: Record<string, unknown> } })
    .process?.env;
  if (processEnv && isKvNamespace(processEnv.MOVIE_KITONGA_KV)) {
    return processEnv.MOVIE_KITONGA_KV;
  }

  return null;
}

function parsePostsArray(raw: unknown): PostRecord[] {
  if (Array.isArray(raw)) {
    return raw.filter((item): item is PostRecord =>
      Boolean(item && typeof item === "object")
    );
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.posts)) {
      return obj.posts.filter((item): item is PostRecord =>
        Boolean(item && typeof item === "object")
      );
    }
    if (Array.isArray(obj.movies)) {
      return obj.movies.filter((item): item is PostRecord =>
        Boolean(item && typeof item === "object")
      );
    }
  }
  return [];
}

async function fetchFromLegacySource(): Promise<PostRecord[]> {
  try {
    const res = await fetch(LEGACY_POSTS_URL, {
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = await res.json();
    return parsePostsArray(data);
  } catch {
    return [];
  }
}

async function readStoredPosts(seedIfEmpty = true): Promise<PostRecord[]> {
  const kv = await getPostsKv();
  if (kv) {
    try {
      const saved = await kv.get(KV_POSTS_KEY, { type: "json" });
      const parsed = parsePostsArray(saved);
      if (parsed.length > 0) {
        memoryFallback.posts = parsed;
        return parsed;
      }
    } catch {
      try {
        const textVal = await kv.get(KV_POSTS_KEY, { type: "text" });
        if (typeof textVal === "string" && textVal.trim()) {
          const parsedText = parsePostsArray(JSON.parse(textVal));
          if (parsedText.length > 0) {
            memoryFallback.posts = parsedText;
            return parsedText;
          }
        }
      } catch {
        // Endelea kujaribu chanzo mbadala
      }
    }

    if (seedIfEmpty) {
      const seeded = await fetchFromLegacySource();
      if (seeded.length > 0) {
        await writeStoredPosts(seeded);
        return seeded;
      }
    }
    return [];
  }

  if (memoryFallback.posts.length > 0) {
    return memoryFallback.posts;
  }

  if (seedIfEmpty) {
    const seeded = await fetchFromLegacySource();
    if (seeded.length > 0) {
      memoryFallback.posts = seeded;
      return seeded;
    }
  }

  return [];
}

async function writeStoredPosts(posts: PostRecord[]): Promise<void> {
  memoryFallback.posts = posts;
  const kv = await getPostsKv();
  if (kv) {
    await kv.put(KV_POSTS_KEY, JSON.stringify(posts));
  }
}

export async function GET() {
  try {
    const posts = await readStoredPosts(true);
    return NextResponse.json(
      { ok: true, posts, movies: posts },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to load posts", posts: [] },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;

    const incomingList = parsePostsArray(body);
    if (
      incomingList.length > 0 ||
      Array.isArray(body?.posts) ||
      Array.isArray(body?.movies)
    ) {
      await writeStoredPosts(incomingList);
      return NextResponse.json({
        ok: true,
        posts: incomingList,
        total: incomingList.length,
      });
    }

    if (body && typeof body === "object" && (body.title || body.id)) {
      const current = await readStoredPosts(true);
      const targetId =
        body.id !== undefined && body.id !== null ? String(body.id) : "";
      const record: PostRecord = {
        ...body,
        id: targetId || `post_${Date.now()}`,
      };

      const existingIndex = targetId
        ? current.findIndex((item) => String(item.id) === targetId)
        : -1;

      const updated =
        existingIndex >= 0
          ? current.map((item, idx) => (idx === existingIndex ? record : item))
          : [record, ...current];

      await writeStoredPosts(updated);
      return NextResponse.json({
        ok: true,
        post: record,
        posts: updated,
        total: updated.length,
      });
    }

    return NextResponse.json(
      { ok: false, error: "Invalid post payload" },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to save post" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const url = new URL(req.url);
    const idParam = url.searchParams.get("id") || "";
    if (!idParam) {
      return NextResponse.json(
        { ok: false, error: "Missing id parameter" },
        { status: 400 }
      );
    }

    const current = await readStoredPosts(true);
    const filtered = current.filter((item) => String(item.id) !== idParam);
    await writeStoredPosts(filtered);

    return NextResponse.json({
      ok: true,
      posts: filtered,
      total: filtered.length,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to delete post" },
      { status: 500 }
    );
  }
}
