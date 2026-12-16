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

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

const TRUEHOST_POSTS_API_URL =
  process.env.TRUEHOST_POSTS_API_URL?.trim() ||
  "https://moviekitonga.com/api-posts.php";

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
      id:
        rawId !== undefined && rawId !== null
          ? String(rawId)
          : `${Date.now()}-${i + 1}`,
      title:
        typeof rawTitle === "string" && rawTitle.trim()
          ? rawTitle
          : `Episode ${i + 1}`,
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
    typeof rawTitle === "string" && rawTitle.trim()
      ? rawTitle.trim()
      : "Untitled";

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

export async function GET() {
  try {
    const res = await fetch(TRUEHOST_POSTS_API_URL, {
      method: "GET",
      cache: "no-store",
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        {
          posts: [],
          persistent: false,
          warning: errText || `Truehost GET error (${res.status})`,
        },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    const data: unknown = await res.json();
    const record = isRecord(data) ? data : {};
    const posts = parsePostsArray(record["posts"]);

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
        : "Imeshindwa kusoma machapisho kutoka Truehost";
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

    const res = await fetch(TRUEHOST_POSTS_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const data: unknown = await res.json().catch(() => ({}));
    const record = isRecord(data) ? data : {};

    if (!res.ok) {
      const errMsg =
        typeof record["error"] === "string"
          ? record["error"]
          : "Imeshindwa kuhifadhi chapisho kwenye Truehost";
      return NextResponse.json(
        { error: errMsg },
        { status: res.status || 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        ...(isRecord(record["post"])
          ? { post: normalizePost(record["post"]) }
          : {}),
        posts: parsePostsArray(record["posts"]),
        persistent: true,
      },
      { status: res.status === 201 ? 201 : 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Imeshindwa kutuma chapisho kwenda Truehost";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();
    const targetUrl = id
      ? `${TRUEHOST_POSTS_API_URL}?id=${encodeURIComponent(id)}`
      : TRUEHOST_POSTS_API_URL;

    const res = await fetch(targetUrl, {
      method: "DELETE",
      cache: "no-store",
    });

    const data: unknown = await res.json().catch(() => ({}));
    const record = isRecord(data) ? data : {};

    if (!res.ok) {
      const errMsg =
        typeof record["error"] === "string"
          ? record["error"]
          : "Imeshindwa kufuta chapisho kwenye Truehost";
      return NextResponse.json(
        { error: errMsg },
        { status: res.status || 500, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        deletedId: record["deletedId"] ?? id,
        posts: parsePostsArray(record["posts"]),
        persistent: true,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Imeshindwa kufuta chapisho kwenye Truehost";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
