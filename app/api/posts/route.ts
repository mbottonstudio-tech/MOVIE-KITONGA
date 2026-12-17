import { NextResponse } from "next/server";

const KV_POSTS_KEY = "movie_kitonga_posts_v1";
const LEGACY_POSTS_URL = "https://media.moviekitonga.com/api/posts.php";
const memoryPosts: Record<string, unknown>[] = [];

type KvLike = {
  get: (key: string, opts?: { type?: "text" | "json" }) => Promise<unknown>;
  put: (key: string, value: string) => Promise<void>;
};

function getKv(): KvLike | null {
  const g = globalThis as Record<string, unknown>;
  const envFromGlobal =
    g.env && typeof g.env === "object"
      ? (g.env as Record<string, unknown>)
      : g;
  const ctxEnv =
    g.__CLOUDFLARE_CONTEXT__ &&
    typeof g.__CLOUDFLARE_CONTEXT__ === "object" &&
    (g.__CLOUDFLARE_CONTEXT__ as Record<string, unknown>).env &&
    typeof (g.__CLOUDFLARE_CONTEXT__ as Record<string, unknown>).env === "object"
      ? ((g.__CLOUDFLARE_CONTEXT__ as Record<string, unknown>).env as Record<
          string,
          unknown
        >)
      : {};
  const procEnv =
    typeof process !== "undefined" && process.env
      ? (process.env as Record<string, unknown>)
      : {};

  const kv = (ctxEnv.MOVIE_KITONGA_KV ||
    envFromGlobal.MOVIE_KITONGA_KV ||
    g.MOVIE_KITONGA_KV ||
    procEnv.MOVIE_KITONGA_KV) as KvLike | undefined;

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
    if (Array.isArray(obj.data)) {
      return obj.data.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item && typeof item === "object")
      );
    }
  }
  return [];
}

function postKey(item: Record<string, unknown>): string {
  const id =
    item.id !== undefined && item.id !== null ? String(item.id).trim() : "";
  if (id) return `id:${id.toLowerCase()}`;
  const title = String(item.title || item.name || "")
    .trim()
    .toLowerCase();
  return title ? `title:${title}` : "";
}

function mergePosts(
  primaryList: Record<string, unknown>[],
  secondaryList: Record<string, unknown>[]
): Record<string, unknown>[] {
  const map = new Map<string, Record<string, unknown>>();
  const orderedKeys: string[] = [];

  const addItem = (item: Record<string, unknown>) => {
    const key = postKey(item) || `idx_${orderedKeys.length}_${Math.random()}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
      orderedKeys.push(key);
    } else {
      map.set(key, {
        ...existing,
        ...item,
        videoUrl:
          item.videoUrl ||
          item.video_url ||
          existing.videoUrl ||
          existing.video_url,
        teaserUrl:
          item.teaserUrl ||
          item.teaser_url ||
          existing.teaserUrl ||
          existing.teaser_url,
        poster:
          item.poster ||
          item.thumbnail ||
          existing.poster ||
          existing.thumbnail,
        description: item.description || existing.description,
      });
    }
  };

  for (const item of primaryList) addItem(item);
  for (const item of secondaryList) addItem(item);

  return orderedKeys.map((k) => map.get(k)!).filter(Boolean);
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
  let storedList: Record<string, unknown>[] = [];

  if (kv) {
    try {
      const saved = await kv.get(KV_POSTS_KEY, { type: "json" });
      storedList = extractPosts(saved);
    } catch {
      storedList = [];
    }
  } else if (memoryPosts.length > 0) {
    storedList = [...memoryPosts];
  }

  if (!seedIfEmpty) {
    return storedList;
  }

  const legacyList = await fetchLegacyPosts();
  const merged = mergePosts(storedList, legacyList);

  if (merged.length > 0) {
    memoryPosts.splice(0, memoryPosts.length, ...merged);
    if (kv && merged.length > storedList.length) {
      await kv.put(KV_POSTS_KEY, JSON.stringify(merged)).catch(() => {});
    }
  }

  return merged;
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
    const kv = getKv();
    const posts = await loadPosts(true);
    return NextResponse.json(
      {
        ok: true,
        persistent: Boolean(kv),
        posts,
        movies: posts,
      },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch {
    return NextResponse.json(
      { ok: false, persistent: false, error: "Failed to load posts", posts: [] },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const bulkList = extractPosts(body);

    if (Array.isArray(body?.posts) || Array.isArray(body?.movies)) {
      if (bulkList.length === 0) {
        const existing = await loadPosts(true);
        return NextResponse.json({
          ok: true,
          persistent: Boolean(getKv()),
          posts: existing,
          total: existing.length,
          ignoredEmptyOverwrite: true,
        });
      }

      const existing = await loadPosts(false);
      const mergedBulk = mergePosts(bulkList, existing);
      const saved = await savePosts(mergedBulk);
      return NextResponse.json({
        ok: true,
        persistent: saved,
        posts: mergedBulk,
        total: mergedBulk.length,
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
          ? current.map((item, i) => (i === idx ? { ...item, ...record } : item))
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
