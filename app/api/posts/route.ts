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

function normalizeEpisodes(
  rawEpisodes: unknown,
  fallbackAccess: "Free" | "VIP" = "Free",
  fallbackPrice = "",
  fallbackPaymentLink = ""
): EpisodeItem[] {
  if (!Array.isArray(rawEpisodes)) return [];

  return rawEpisodes
    .filter((item: unknown): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .map((ep, index) => {
      const access: "Free" | "VIP" =
        ep.access === "VIP"
          ? "VIP"
          : ep.access === "Free"
          ? "Free"
          : fallbackAccess;

      const price =
        typeof ep.price === "string" && ep.price.trim()
          ? ep.price.trim()
          : access === "VIP"
          ? fallbackPrice
          : "";

      const paymentLink =
        typeof ep.paymentLink === "string" && ep.paymentLink.trim()
          ? ep.paymentLink.trim()
          : access === "VIP"
          ? fallbackPaymentLink
          : "";

      return {
        id: String(ep.id ?? `${Date.now()}-${index + 1}`),
        title: String(ep.title ?? `Episode ${index + 1}`),
        url: String(ep.url ?? ""),
        access,
        price,
        paymentLink,
      };
    });
}

function normalizePost(post: Partial<AdminPost>): AdminPost {
  const access: "Free" | "VIP" = post.access === "VIP" ? "VIP" : "Free";
  const price = String(post.price || "");
  const paymentLink = String(post.paymentLink || "");
  const id = String(
    post.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  );

  return {
    id,
    title: String(post.title || "Untitled"),
    season: String(post.season || ""),
    year: String(post.year || ""),
    access,
    status: post.status === "DRAFT" ? "DRAFT" : "PUBLISHED",
    category: String(post.category || ""),
    paymentLink,
    price,
    poster: String(post.poster || ""),
    videoUrl: String(post.videoUrl || ""),
    teaserUrl: String(post.teaserUrl || ""),
    description: String(post.description || ""),
    featuredTop: Boolean(post.featuredTop ?? false),
    episodes: normalizeEpisodes(post.episodes, access, price, paymentLink),
    createdAt: String(post.createdAt || new Date().toISOString()),
  };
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
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item: unknown): item is Partial<AdminPost> =>
        Boolean(item && typeof item === "object")
      )
      .map((item) => normalizePost(item));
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
    const body = await request.json();
    const kv = getPostsKV();

    if (!kv) {
      return NextResponse.json(
        { error: "Binding ya POSTS_KV haikupatikana kwenye runtime ya Worker." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const existing = await readPostsFromKV(kv);

    if (Array.isArray(body?.posts)) {
      const incomingList = body.posts
        .filter((item: unknown): item is Partial<AdminPost> =>
          Boolean(item && typeof item === "object")
        )
        .map((item) => normalizePost(item));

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

    if (body?.post && typeof body.post === "object") {
      const normalized = normalizePost(body.post as Partial<AdminPost>);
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
    let id = searchParams.get("id")?.trim() || "";

    if (!id) {
      try {
        const body = await request.json();
        if (typeof body?.id === "string") {
          id = body.id.trim();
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
