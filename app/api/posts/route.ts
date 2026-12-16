import { NextResponse } from "next/server";

const KV_POSTS_KEY = "movie_kitonga_posts_v1";
const LEGACY_POSTS_URL = "https://media.moviekitonga.com/api/posts.php";
const memoryPosts: Record<string, unknown>[] = [];

function getKv() {
  const g = globalThis as Record<string, unknown>;
  const env = (g.env && typeof g.env === "object" ? g.env : g) as Record<
    string,
    unknown
  >;
  const kv = env.MOVIE_KITONGA_KV as
    | {
        get: (key: string, opts?: { type?: "text" | "json" }) => Promise<unknown>;
        put: (key: string, value: string) => Promise<void>;
      }
    | undefined;
  if (kv && typeof kv.get === "function" && typeof kv.put === "function") {
    return kv;
  }
  return null;
}

function extractPosts(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) {
    return raw.filter(
      (item): item is Record<string, unknown> =>
        Boolean(item && typeof item === "object")
    );
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.posts)) {
      return obj.posts.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item && typeof item === "object")
      );
    }
    if (Array.isArray(obj.movies)) {
      return obj.movies.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item && typeof item === "object")
      );
    }
  }
  return [];
}

async function fetchLegacyPosts(): Promise<Record<string, unknown>[]> {
  try {
    const res = await fetch(LEGACY_POSTS_URL, { cache: "no-store" });
    if (!res.ok) return [];
    const json = await res.json();
    return extractPosts(json);
  } catch {
    return [];
  }
}

async function loadPosts(seedIfEmpty = true): Promise<Record<string, unknown>[]> {
  const kv = getKv();
  if (kv) {
    try {
      const saved = await kv.get(KV_POSTS_KEY, { type: "json" });
      const list = extractPosts(saved);
      if (list.length > 0) {
        return list;
      }
    } catch {
      // Endelea na seed au fallback
    }

    if (seedIfEmpty) {
      const seeded = await fetchLegacyPosts();
      if (seeded.length > 0) {
        await kv.put(KV_POSTS_KEY, JSON.stringify(seeded));
        return seeded;
      }
    }
    return [];
  }

  if (memoryPosts.length > 0) return memoryPosts;
  if (seedIfEmpty) {
    const seeded = await fetchLegacyPosts();
    if (seeded.length > 0) {
      memoryPosts.splice(0, memoryPosts.length, ...seeded);
      return seeded;
    }
  }
  return [];
}

async function savePosts(list: Record<string, unknown>[]) {
  memoryPosts.splice(0, memoryPosts.length, ...list);
  const kv = getKv();
  if (kv) {
    await kv.put(KV_POSTS_KEY, JSON.stringify(list));
    return true;
  }
  return false;
}

export async function GET() {
  try {
    const posts = await loadPosts(true);
    return NextResponse.json(
      { ok: true, posts, movies: posts },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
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
    const bulkList = extractPosts(body);

    if (
      bulkList.length > 0 ||
      Array.isArray(body?.posts) ||
      Array.isArray(body?.movies)
    ) {
      const saved = await savePosts(bulkList);
      return NextResponse.json({
        ok: true,
        persistent: saved,
        posts: bulkList,
        total: bulkList.length,
      });
    }

    if (body && typeof body === "object" && (body.title || body.id)) {
      const current = await loadPosts(true);
      const targetId =
        body.id !== undefined && body.id !== null ? String(body.id) : "";
      const record: Record<string, unknown> = {
        ...body,
        id: targetId || `post_${Date.now()}`,
      };

      const idx = targetId
        ? current.findIndex((item) => String(item.id) === targetId)
        : -1;
      const updated =
        idx >= 0
          ? current.map((item, i) => (i === idx ? record : item))
          : [record, ...current];

      const saved = await savePosts(updated);
      return NextResponse.json({
        ok: true,
        persistent: saved,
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
    const id = url.searchParams.get("id") || "";
    if (!id) {
      return NextResponse.json(
        { ok: false, error: "Missing id parameter" },
        { status: 400 }
      );
    }

    const current = await loadPosts(true);
    const filtered = current.filter((item) => String(item.id) !== id);
    const saved = await savePosts(filtered);

    return NextResponse.json({
      ok: true,
      persistent: saved,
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
