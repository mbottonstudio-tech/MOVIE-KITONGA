import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const POSTS_KV_KEY = "movie_kitonga_posts_v1.json";
const POSTS_R2_KEY = "movie_kitonga_posts_v1.json";
const memoryPosts: Record<string, unknown>[] = [];

type KVNamespaceLike = {
  get: <T = unknown>(
    key: string,
    type?: "text" | "json" | "arrayBuffer" | "stream"
  ) => Promise<T | null>;
  put: (
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ) => Promise<void>;
};

type R2ObjectBodyLike = {
  json: <T = unknown>() => Promise<T>;
};

type R2BucketLike = {
  get: (key: string) => Promise<R2ObjectBodyLike | null>;
  put: (
    key: string,
    value: string,
    options?: { httpMetadata?: { contentType?: string } }
  ) => Promise<unknown>;
};

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

async function getEnvRecord(): Promise<Record<string, unknown>> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    if (ctx?.env && typeof ctx.env === "object") {
      return ctx.env as Record<string, unknown>;
    }
  } catch {
    try {
      const ctx = getCloudflareContext();
      if (ctx?.env && typeof ctx.env === "object") {
        return ctx.env as Record<string, unknown>;
      }
    } catch {
      // Wakati wa build au nje ya request context
    }
  }

  const g = globalThis as Record<string, unknown>;
  if (g.env && typeof g.env === "object") {
    return g.env as Record<string, unknown>;
  }
  return {};
}

async function getKVBinding(): Promise<KVNamespaceLike | null> {
  const env = await getEnvRecord();
  const kv = (env.MOVIE_KITONGA_KV ||
    env.POSTS_KV ||
    env.PAYMENTS_KV ||
    env.KV) as KVNamespaceLike | undefined;

  if (kv && typeof kv.get === "function" && typeof kv.put === "function") {
    return kv;
  }
  return null;
}

async function getR2Fallback(): Promise<R2BucketLike | null> {
  const env = await getEnvRecord();
  const bucket = env.NEXT_INC_CACHE_R2_BUCKET as R2BucketLike | undefined;

  if (
    bucket &&
    typeof bucket.get === "function" &&
    typeof bucket.put === "function"
  ) {
    return bucket;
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
    for (const key of ["posts", "movies", "data"] as const) {
      if (Array.isArray(obj[key])) {
        return (obj[key] as unknown[]).filter(
          (item): item is Record<string, unknown> =>
            Boolean(item && typeof item === "object")
        );
      }
    }
  }
  return [];
}

function normalizeId(raw: unknown): string {
  return raw !== undefined && raw !== null
    ? String(raw).trim().toLowerCase()
    : "";
}

function normalizePriceField(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const cleaned = String(raw).replace(/[^0-9.]/g, "").trim();
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return String(Math.round(num));
}

function postKey(item: Record<string, unknown>): string {
  const id = normalizeId(item.id);
  if (id) return `id:${id}`;
  const title = String(item.title || item.name || "")
    .trim()
    .toLowerCase();
  return title ? `title:${title}` : "";
}

function dedupePosts(list: Record<string, unknown>[]): Record<string, unknown>[] {
  const map = new Map<string, Record<string, unknown>>();
  const orderedKeys: string[] = [];

  for (const rawItem of list) {
    const cleanPrice = normalizePriceField(rawItem.price);
    const item: Record<string, unknown> = {
      ...rawItem,
      ...(cleanPrice !== undefined ? { price: cleanPrice } : {}),
    };

    const key =
      postKey(item) || `idx_${orderedKeys.length}_${crypto.randomUUID()}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
      orderedKeys.push(key);
    } else {
      const mergedPrice =
        cleanPrice !== undefined ? cleanPrice : existing.price;
      map.set(key, {
        ...existing,
        ...item,
        ...(mergedPrice !== undefined ? { price: mergedPrice } : {}),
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
  }

  return orderedKeys.map((k) => map.get(k)!).filter(Boolean);
}

async function loadPosts(): Promise<Record<string, unknown>[]> {
  const kv = await getKVBinding();
  if (kv) {
    try {
      const saved = await kv.get<unknown>(POSTS_KV_KEY, "json");
      if (saved !== null && saved !== undefined) {
        const parsed = dedupePosts(extractPosts(saved));
        memoryPosts.splice(0, memoryPosts.length, ...parsed);
        return parsed;
      }
    } catch {
      // Endelea kwenye fallback
    }
  }

  const bucket = await getR2Fallback();
  if (bucket) {
    try {
      const obj = await bucket.get(POSTS_R2_KEY);
      if (obj) {
        const saved = await obj.json();
        const parsed = dedupePosts(extractPosts(saved));
        memoryPosts.splice(0, memoryPosts.length, ...parsed);
        return parsed;
      }
    } catch {
      // Endelea kwenye memory
    }
  }

  return [...memoryPosts];
}

async function savePosts(
  list: Record<string, unknown>[]
): Promise<{ persistent: boolean; storage: "kv" | "r2" | "memory" }> {
  memoryPosts.splice(0, memoryPosts.length, ...list);

  const kv = await getKVBinding();
  if (kv) {
    await kv.put(POSTS_KV_KEY, JSON.stringify(list));
    return { persistent: true, storage: "kv" };
  }

  const bucket = await getR2Fallback();
  if (bucket) {
    await bucket.put(POSTS_R2_KEY, JSON.stringify(list), {
      httpMetadata: { contentType: "application/json" },
    });
    return { persistent: true, storage: "r2" };
  }

  return { persistent: false, storage: "memory" };
}

export async function GET() {
  try {
    const kv = await getKVBinding();
    const r2 = kv ? null : await getR2Fallback();
    const posts = await loadPosts();
    return NextResponse.json(
      {
        ok: true,
        persistent: Boolean(kv || r2),
        storage: kv ? "kv" : r2 ? "r2" : "memory",
        posts,
        movies: posts,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        persistent: false,
        error: "Failed to load posts",
        posts: [],
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const bulkList = extractPosts(body);

    if (Array.isArray(body?.posts) || Array.isArray(body?.movies)) {
      if (bulkList.length === 0 && body?.allowEmpty !== true) {
        const existing = await loadPosts();
        const kv = await getKVBinding();
        const r2 = kv ? null : await getR2Fallback();
        return NextResponse.json(
          {
            ok: true,
            persistent: Boolean(kv || r2),
            storage: kv ? "kv" : r2 ? "r2" : "memory",
            posts: existing,
            total: existing.length,
            ignoredEmptyOverwrite: true,
          },
          { headers: NO_STORE_HEADERS }
        );
      }

      const nextList = dedupePosts(bulkList);
      const saved = await savePosts(nextList);
      return NextResponse.json(
        {
          ok: true,
          ...saved,
          posts: nextList,
          total: nextList.length,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body && typeof body === "object" && (body.title || body.id)) {
      const current = await loadPosts();
      const targetId = normalizeId(body.id);
      const cleanPrice = normalizePriceField(body.price);
      const record: Record<string, unknown> = {
        ...body,
        ...(cleanPrice !== undefined ? { price: cleanPrice } : {}),
        id: String(body.id ?? `post_${Date.now()}`).trim(),
      };

      const idx = targetId
        ? current.findIndex((item) => normalizeId(item.id) === targetId)
        : -1;
      const updated =
        idx >= 0
          ? current.map((item, i) =>
              i === idx ? { ...item, ...record } : item
            )
          : [record, ...current];

      const deduped = dedupePosts(updated);
      const saved = await savePosts(deduped);
      return NextResponse.json(
        {
          ok: true,
          ...saved,
          post: record,
          posts: deduped,
          total: deduped.length,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: false, error: "Invalid post payload" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to save post" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const url = new URL(req.url);
    const id = normalizeId(url.searchParams.get("id"));
    if (!id) {
      return NextResponse.json(
        { ok: false, error: "Missing id parameter" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const current = await loadPosts();
    const filtered = current.filter((item) => normalizeId(item.id) !== id);
    const saved = await savePosts(filtered);

    return NextResponse.json(
      {
        ok: true,
        ...saved,
        posts: filtered,
        total: filtered.length,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Failed to delete post" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
