import { NextResponse } from "next/server";

export type EpisodeItem = {
  id: string;
  title: string;
  url: string;
  access?: "Free" | "VIP";
  price?: string;
  paymentLink?: string;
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

type KVLike = {
  get(
    key: string,
    options?: { type?: "text" | "json" | "arrayBuffer" | "stream" }
  ): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
};

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

const POSTS_KV_KEY = "movie_kitonga_posts_v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object");
}

function normalizeEpisodes(
  rawEpisodes: unknown,
  fallbackAccess: "Free" | "VIP" = "Free",
  fallbackPrice = "",
  fallbackPaymentLink = ""
): EpisodeItem[] {
  if (!Array.isArray(rawEpisodes)) return [];

  const result: EpisodeItem[] = [];
  for (let i = 0; i < rawEpisodes.length; i++) {
    const rawEp: unknown = rawEpisodes[i];
    if (!isRecord(rawEp)) continue;

    const rawAccess = rawEp["access"];
    const access: "Free" | "VIP" =
      rawAccess === "VIP"
        ? "VIP"
        : rawAccess === "Free"
        ? "Free"
        : fallbackAccess;

    const rawPrice = rawEp["price"];
    const price =
      typeof rawPrice === "string" && rawPrice.trim()
        ? rawPrice.trim()
        : access === "VIP"
        ? fallbackPrice
        : "";

    const rawPaymentLink = rawEp["paymentLink"];
    const paymentLink =
      typeof rawPaymentLink === "string" && rawPaymentLink.trim()
        ? rawPaymentLink.trim()
        : access === "VIP"
        ? fallbackPaymentLink
        : "";

    const rawId = rawEp["id"];
    const rawTitle = rawEp["title"];
    const rawUrl = rawEp["url"];

    result.push({
      id: rawId !== undefined && rawId !== null ? String(rawId) : `${Date.now()}-${i + 1}`,
      title: typeof rawTitle === "string" && rawTitle.trim() ? rawTitle : `Episode ${i + 1}`,
      url: typeof rawUrl === "string" ? rawUrl : "",
      access,
      price,
      paymentLink,
    });
  }

  return result;
}

function normalizePost(rawInput: unknown): AdminPost {
  const src: Record<string, unknown> = isRecord(rawInput) ? rawInput : {};

  const rawAccess = src["access"];
  const access: "Free" | "VIP" = rawAccess === "VIP" ? "VIP" : "Free";

  const rawPrice = src["price"];
  const price = typeof rawPrice === "string" ? rawPrice : "";

  const rawPaymentLink = src["paymentLink"];
  const paymentLink = typeof rawPaymentLink === "string" ? rawPaymentLink : "";

  const rawId = src["id"];
  const id =
    typeof rawId === "string" && rawId.trim()
      ? rawId.trim()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const rawTitle = src["title"];
  const title =
    typeof rawTitle === "string" && rawTitle.trim() ? rawTitle.trim() : "Untitled";

  const rawStatus = src["status"];
  const status: "PUBLISHED" | "DRAFT" =
    rawStatus === "DRAFT" ? "DRAFT" : "PUBLISHED";

  const rawCreatedAt = src["createdAt"];
  const createdAt =
    typeof rawCreatedAt === "string" && rawCreatedAt.trim()
      ? rawCreatedAt
      : new Date().toISOString();

  return {
    id,
    title,
    season: typeof src["season"] === "string" ? src["season"] : "",
    year: typeof src["year"] === "string" ? src["year"] : "",
    access,
    status,
    category: typeof src["category"] === "string" ? src["category"] : "",
    paymentLink,
    price,
    poster: typeof src["poster"] === "string" ? src["poster"] : "",
    videoUrl: typeof src["videoUrl"] === "string" ? src["videoUrl"] : "",
    teaserUrl: typeof src["teaserUrl"] === "string" ? src["teaserUrl"] : "",
    description: typeof src["description"] === "string" ? src["description"] : "",
    featuredTop: Boolean(src["featuredTop"]),
    episodes: normalizeEpisodes(src["episodes"], access, price, paymentLink),
    createdAt,
  };
}

function parsePostsArray(rawList: unknown): AdminPost[] {
  if (!Array.isArray(rawList)) return [];
  const items: AdminPost[] = [];
  for (let i = 0; i < rawList.length; i++) {
    const entry: unknown = rawList[i];
    if (isRecord(entry)) {
      items.push(normalizePost(entry));
    }
  }
  return items;
}

function getPostsKV(): KVLike | null {
  const g = globalThis as unknown as {
    POSTS_KV?: KVLike;
    __env?: { POSTS_KV?: KVLike };
    process?: { env?: { POSTS_KV?: KVLike } };
  };

  if (g.POSTS_KV && typeof g.POSTS_KV.get === "function") {
    return g.POSTS_KV;
  }
  if (g.__env?.POSTS_KV && typeof g.__env.POSTS_KV.get === "function") {
    return g.__env.POSTS_KV;
  }
  if (
    g.process?.env?.POSTS_KV &&
    typeof g.process.env.POSTS_KV.get === "function"
  ) {
    return g.process.env.POSTS_KV;
  }
  return null;
}

async function readPostsFromKV(kv: KVLike): Promise<AdminPost[]> {
  const raw = await kv.get(POSTS_KV_KEY, { type: "text" });
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsePostsArray(parsed);
  } catch {
    return [];
  }
}

async function writePostsToKV(
  kv: KVLike,
  posts: AdminPost[]
): Promise<AdminPost[]> {
  const sorted = [...posts].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  await kv.put(POSTS_KV_KEY, JSON.stringify(sorted));
  return sorted;
}

export async function GET() {
  try {
    const kv = getPostsKV();
    if (!kv) {
      return NextResponse.json(
        {
          posts: [],
          persistent: false,
          warning: "Binding ya POSTS_KV haikupatikana kwenye runtime ya Worker.",
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const posts = await readPostsFromKV(kv);
    return NextResponse.json(
      {
        posts,
        persistent: true,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Imeshindwa kusoma machapisho kutoka KV";
    return NextResponse.json(
      {
        posts: [],
        persistent: false,
        warning: message,
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  try {
    const rawBody: unknown = await request.json();
    const body: Record<string, unknown> = isRecord(rawBody) ? rawBody : {};

    const kv = getPostsKV();
    if (!kv) {
      return NextResponse.json(
        { error: "Binding ya POSTS_KV haikupatikana kwenye runtime ya Worker." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const existing = await readPostsFromKV(kv);
    const rawPosts = body["posts"];

    if (Array.isArray(rawPosts)) {
      const incomingList = parsePostsArray(rawPosts);
      const mergedMap = new Map<string, AdminPost>();
      for (const post of existing) {
        mergedMap.set(post.id, post);
      }
      for (const post of incomingList) {
        mergedMap.set(post.id, post);
      }

      const updated = await writePostsToKV(kv, Array.from(mergedMap.values()));
      return NextResponse.json(
        {
          posts: updated,
          persistent: true,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const singlePost = body["post"];
    if (isRecord(singlePost)) {
      const normalized = normalizePost(singlePost);
      const withoutDup = existing.filter((item) => item.id !== normalized.id);
      const updated = await writePostsToKV(kv, [normalized, ...withoutDup]);

      return NextResponse.json(
        {
          post: normalized,
          posts: updated,
          persistent: true,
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
      err instanceof Error
        ? err.message
        : "Imeshindwa kuhifadhi chapisho kwenye KV";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    let id = (searchParams.get("id") || "").trim();

    if (!id) {
      try {
        const rawBody: unknown = await request.json();
        if (isRecord(rawBody) && typeof rawBody["id"] === "string") {
          id = rawBody["id"].trim();
        }
      } catch {
        // Hakuna JSON body
      }
    }

    if (!id) {
      return NextResponse.json(
        { error: "ID ya chapisho inahitajika" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const kv = getPostsKV();
    if (!kv) {
      return NextResponse.json(
        { error: "Binding ya POSTS_KV haikupatikana kwenye runtime ya Worker." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const existing = await readPostsFromKV(kv);
    const remaining = existing.filter((item) => item.id !== id);
    const updated = await writePostsToKV(kv, remaining);

    return NextResponse.json(
      {
        deletedId: id,
        posts: updated,
        persistent: true,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Imeshindwa kufuta chapisho kwenye KV";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
