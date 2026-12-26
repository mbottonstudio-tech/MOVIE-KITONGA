import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const POSTS_KV_KEY = "movie_kitonga_posts_v1.json";
const POSTS_R2_KEY = "movie_kitonga_posts_v1.json";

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

type StorageBackend =
  | { storage: "kv"; persistent: true; kv: KVNamespaceLike; r2: null }
  | { storage: "r2"; persistent: true; kv: null; r2: R2BucketLike }
  | { storage: "none"; persistent: false; kv: null; r2: null };

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

function makeFallbackId(): string {
  const webCrypto = globalThis.crypto;
  if (webCrypto && typeof webCrypto.randomUUID === "function") {
    return webCrypto.randomUUID();
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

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
  return {};
}

async function getStorageBackend(): Promise<StorageBackend> {
  const env = await getEnvRecord();

  const kv = (env.MOVIE_KITONGA_KV ||
    env.POSTS_KV ||
    env.PAYMENTS_KV ||
    env.KV) as KVNamespaceLike | undefined;

  if (kv && typeof kv.get === "function" && typeof kv.put === "function") {
    return { storage: "kv", persistent: true, kv, r2: null };
  }

  const bucket = env.NEXT_INC_CACHE_R2_BUCKET as R2BucketLike | undefined;
  if (
    bucket &&
    typeof bucket.get === "function" &&
    typeof bucket.put === "function"
  ) {
    return { storage: "r2", persistent: true, kv: null, r2: bucket };
  }

  return { storage: "none", persistent: false, kv: null, r2: null };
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

function formatPriceTzs(price?: string): string | undefined {
  if (!price) return undefined;
  const num = Number(price);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return `TZS ${num.toLocaleString("en-US")}`;
}

function normalizeEpisodesPrices(
  rawEpisodes: unknown,
  fallbackPrice?: string,
  fallbackPaymentLink?: string
): unknown {
  if (!Array.isArray(rawEpisodes)) return rawEpisodes;
  return rawEpisodes.map((ep) => {
    if (!ep || typeof ep !== "object") return ep;
    const e = ep as Record<string, unknown>;
    const epAccess = e.access === "VIP" ? "VIP" : "Free";
    const cleanEpPrice =
      normalizePriceField(e.price) ??
      (epAccess === "VIP" ? fallbackPrice : undefined);
    const rawLink = String(e.paymentLink ?? "").trim();
    const cleanLink =
      epAccess === "VIP"
        ? rawLink || fallbackPaymentLink || "palmpesa:auto"
        : "";

    return {
      ...e,
      access: epAccess,
      ...(cleanEpPrice !== undefined
        ? {
            price: cleanEpPrice,
            priceFormatted: formatPriceTzs(cleanEpPrice),
            currency: "TZS",
          }
        : {}),
      ...(epAccess === "VIP" ? { paymentLink: cleanLink } : {}),
    };
  });
}

function postKey(item: Record<string, unknown>): string {
  const id = normalizeId(item.id);
  if (id) return `id:${id}`;
  const title = String(item.title || item.name || "")
    .trim()
    .toLowerCase();
  return title ? `title:${title}` : "";
}

function pickEpisodes(
  incoming: Record<string, unknown>,
  existing?: Record<string, unknown>
): unknown {
  for (const key of ["episodes", "episode_list", "season_episodes"] as const) {
    const val = incoming[key];
    if (Array.isArray(val) && val.length > 0) return val;
  }
  if (existing) {
    for (const key of ["episodes", "episode_list", "season_episodes"] as const) {
      const val = existing[key];
      if (Array.isArray(val) && val.length > 0) return val;
    }
  }
  return incoming.episodes ?? existing?.episodes;
}

function dedupePosts(list: Record<string, unknown>[]): Record<string, unknown>[] {
  const map = new Map<string, Record<string, unknown>>();
  const orderedKeys: string[] = [];

  for (const rawItem of list) {
    const cleanPrice = normalizePriceField(rawItem.price);
    const access = rawItem.access === "VIP" ? "VIP" : "Free";
    const rawLink = String(rawItem.paymentLink ?? "").trim();
    const paymentLink =
      access === "VIP" ? rawLink || "palmpesa:auto" : rawLink;

    const item: Record<string, unknown> = {
      ...rawItem,
      access,
      currency: "TZS",
      ...(cleanPrice !== undefined
        ? { price: cleanPrice, priceFormatted: formatPriceTzs(cleanPrice) }
        : {}),
      ...(access === "VIP" ? { paymentLink } : {}),
    };

    const key =
      postKey(item) || `idx_${orderedKeys.length}_${makeFallbackId()}`;
    const existing = map.get(key);

    if (!existing) {
      const videoUrl = item.videoUrl || item.video_url || "";
      const teaserUrl = item.teaserUrl || item.teaser_url || "";
      const poster = item.poster || item.thumbnail || item.thumbnail_url || "";
      const episodes = normalizeEpisodesPrices(
        pickEpisodes(item),
        cleanPrice,
        paymentLink
      );

      map.set(key, {
        ...item,
        ...(videoUrl ? { videoUrl, video_url: videoUrl } : {}),
        ...(teaserUrl ? { teaserUrl, teaser_url: teaserUrl } : {}),
        ...(poster ? { poster, thumbnail: poster } : {}),
        ...(episodes !== undefined ? { episodes } : {}),
      });
      orderedKeys.push(key);
    } else {
      const mergedPrice =
        cleanPrice !== undefined
          ? cleanPrice
          : (existing.price as string | undefined);
      const mergedLink =
        access === "VIP"
          ? rawLink ||
            (existing.paymentLink as string | undefined) ||
            "palmpesa:auto"
          : (existing.paymentLink as string | undefined) || "";
      const videoUrl =
        item.videoUrl ||
        item.video_url ||
        existing.videoUrl ||
        existing.video_url ||
        "";
      const teaserUrl =
        item.teaserUrl ||
        item.teaser_url ||
        existing.teaserUrl ||
        existing.teaser_url ||
        "";
      const poster =
        item.poster ||
        item.thumbnail ||
        item.thumbnail_url ||
        existing.poster ||
        existing.thumbnail ||
        "";
      const episodes = normalizeEpisodesPrices(
        pickEpisodes(item, existing),
        mergedPrice,
        mergedLink
      );

      map.set(key, {
        ...existing,
        ...item,
        access,
        currency: "TZS",
        ...(mergedPrice !== undefined
          ? { price: mergedPrice, priceFormatted: formatPriceTzs(mergedPrice) }
          : {}),
        ...(access === "VIP" ? { paymentLink: mergedLink } : {}),
        ...(videoUrl ? { videoUrl, video_url: videoUrl } : {}),
        ...(teaserUrl ? { teaserUrl, teaser_url: teaserUrl } : {}),
        ...(poster ? { poster, thumbnail: poster } : {}),
        description: item.description || existing.description,
        ...(episodes !== undefined ? { episodes } : {}),
      });
    }
  }

  return orderedKeys.map((k) => map.get(k)!).filter(Boolean);
}

async function loadPosts(
  backend: StorageBackend
): Promise<Record<string, unknown>[]> {
  try {
    if (backend.storage === "kv") {
      const saved = await backend.kv.get<unknown>(POSTS_KV_KEY, "json");
      return saved ? dedupePosts(extractPosts(saved)) : [];
    }

    if (backend.storage === "r2") {
      const obj = await backend.r2.get(POSTS_R2_KEY);
      if (!obj) return [];
      const saved = await obj.json();
      return dedupePosts(extractPosts(saved));
    }
  } catch (err) {
    console.error("[posts] loadPosts failed:", err);
  }
  return [];
}

async function savePosts(
  backend: StorageBackend,
  list: Record<string, unknown>[]
): Promise<boolean> {
  if (backend.storage === "kv") {
    await backend.kv.put(POSTS_KV_KEY, JSON.stringify(list));
    return true;
  }

  if (backend.storage === "r2") {
    await backend.r2.put(POSTS_R2_KEY, JSON.stringify(list), {
      httpMetadata: { contentType: "application/json" },
    });
    return true;
  }

  return false;
}

export async function GET() {
  try {
    const backend = await getStorageBackend();
    if (!backend.persistent) {
      return NextResponse.json(
        {
          ok: false,
          persistent: false,
          storage: "none",
          error: "MOVIE_KITONGA_KV binding is missing",
          posts: [],
          movies: [],
        },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const posts = await loadPosts(backend);
    return NextResponse.json(
      {
        ok: true,
        persistent: true,
        storage: backend.storage,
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
        movies: [],
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  try {
    const backend = await getStorageBackend();
    if (!backend.persistent) {
      return NextResponse.json(
        { ok: false, error: "MOVIE_KITONGA_KV binding is missing" },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, error: "Invalid JSON payload" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const bulkList = extractPosts(body);

    if (Array.isArray(body.posts) || Array.isArray(body.movies)) {
      if (bulkList.length === 0 && body.allowEmpty !== true) {
        const existing = await loadPosts(backend);
        return NextResponse.json(
          {
            ok: true,
            persistent: true,
            storage: backend.storage,
            posts: existing,
            movies: existing,
            total: existing.length,
            ignoredEmptyOverwrite: true,
          },
          { headers: NO_STORE_HEADERS }
        );
      }

      const nextList = dedupePosts(bulkList);
      await savePosts(backend, nextList);
      return NextResponse.json(
        {
          ok: true,
          persistent: true,
          storage: backend.storage,
          posts: nextList,
          movies: nextList,
          total: nextList.length,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.title || body.id) {
      const current = await loadPosts(backend);
      const targetId = normalizeId(body.id);
      const idx = targetId
        ? current.findIndex((item) => normalizeId(item.id) === targetId)
        : -1;
      const existingItem = idx >= 0 ? current[idx] : undefined;

      const cleanPrice = normalizePriceField(body.price);
      const mergedPrice =
        cleanPrice !== undefined
          ? cleanPrice
          : (existingItem?.price as string | undefined);
      const access = body.access === "VIP" ? "VIP" : "Free";
      const mergedLink =
        access === "VIP"
          ? String(body.paymentLink ?? "").trim() ||
            (existingItem?.paymentLink as string | undefined) ||
            "palmpesa:auto"
          : String(body.paymentLink ?? "").trim();
      const normalizedEps = normalizeEpisodesPrices(
        pickEpisodes(body, existingItem),
        mergedPrice,
        mergedLink
      );

      const record: Record<string, unknown> = {
        ...body,
        access,
        currency: "TZS",
        ...(mergedPrice !== undefined
          ? { price: mergedPrice, priceFormatted: formatPriceTzs(mergedPrice) }
          : {}),
        ...(access === "VIP" ? { paymentLink: mergedLink } : {}),
        ...(normalizedEps !== undefined ? { episodes: normalizedEps } : {}),
        id: String(body.id ?? `post_${Date.now()}`).trim(),
      };

      const updated =
        idx >= 0
          ? current.map((item, i) => (i === idx ? { ...item, ...record } : item))
          : [record, ...current];

      const deduped = dedupePosts(updated);
      await savePosts(backend, deduped);
      return NextResponse.json(
        {
          ok: true,
          persistent: true,
          storage: backend.storage,
          post: record,
          posts: deduped,
          movies: deduped,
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
    const backend = await getStorageBackend();
    if (!backend.persistent) {
      return NextResponse.json(
        { ok: false, error: "MOVIE_KITONGA_KV binding is missing" },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const url = new URL(req.url);
    const id = normalizeId(url.searchParams.get("id"));
    if (!id) {
      return NextResponse.json(
        { ok: false, error: "Missing id parameter" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const current = await loadPosts(backend);
    const filtered = current.filter((item) => normalizeId(item.id) !== id);
    await savePosts(backend, filtered);

    return NextResponse.json(
      {
        ok: true,
        persistent: true,
        storage: backend.storage,
        posts: filtered,
        movies: filtered,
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
