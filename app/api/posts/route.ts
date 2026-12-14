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

const MEDIA_POSTS_API_URL = "https://media.moviekitonga.com/api/posts.php";
const FETCH_TIMEOUT_MS = 8000;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

type DbPostRow = {
  id: string | number;
  title: string;
  category: string | null;
  download_url: string | null;
  thumbnail_url: string | null;
  description: string | null;
  created_at: string;
};

function cleanErrorMessage(rawText: string, status: number): string {
  const trimmed = rawText.trim();
  if (!trimmed || trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<html")) {
    return `Media server unavailable (HTTP ${status}). Check https://media.moviekitonga.com/api/posts.php`;
  }
  return trimmed.slice(0, 240);
}

function normalizeEpisodes(
  rawEpisodes: unknown,
  fallbackAccess: "Free" | "VIP" = "Free",
  fallbackPrice = "",
  fallbackPaymentLink = ""
): EpisodeItem[] {
  if (!Array.isArray(rawEpisodes)) return [];

  return rawEpisodes
    .filter((item): item is Record<string, unknown> =>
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

function rowToAdminPost(row: DbPostRow): AdminPost {
  let payload: Partial<AdminPost> | null = null;
  if (row.description) {
    try {
      const parsed = JSON.parse(row.description);
      if (parsed && typeof parsed === "object" && "title" in parsed) {
        payload = parsed as Partial<AdminPost>;
      }
    } catch {
      payload = null;
    }
  }

  const access: "Free" | "VIP" = payload?.access === "VIP" ? "VIP" : "Free";
  const price = String(payload?.price ?? "");
  const paymentLink = String(payload?.paymentLink ?? "");
  const dbId = String(row.id ?? payload?.id ?? "");

  return {
    id: dbId,
    title: String(payload?.title ?? row.title ?? ""),
    season: String(payload?.season ?? ""),
    year: String(payload?.year ?? ""),
    access,
    status: payload?.status === "DRAFT" ? "DRAFT" : "PUBLISHED",
    category: String(payload?.category ?? row.category ?? ""),
    paymentLink,
    price,
    poster: String(payload?.poster ?? row.thumbnail_url ?? ""),
    videoUrl: String(payload?.videoUrl ?? row.download_url ?? ""),
    teaserUrl: String(payload?.teaserUrl ?? ""),
    description: String(
      payload?.description ?? (payload ? "" : row.description ?? "")
    ),
    featuredTop: Boolean(payload?.featuredTop ?? false),
    episodes: normalizeEpisodes(
      payload?.episodes,
      access,
      price,
      paymentLink
    ),
    createdAt: String(
      payload?.createdAt ?? row.created_at ?? new Date().toISOString()
    ),
  };
}

function adminPostToRow(post: Partial<AdminPost>, explicitId?: string) {
  const access: "Free" | "VIP" = post.access === "VIP" ? "VIP" : "Free";
  const price = String(post.price || "");
  const paymentLink = String(post.paymentLink || "");
  const resolvedId = String(
    (explicitId && explicitId.trim()) ||
      (post.id && String(post.id).trim()) ||
      Date.now()
  );

  const normalized: AdminPost = {
    id: resolvedId,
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

  return {
    normalized,
    row: {
      id: normalized.id,
      title: normalized.title,
      category: normalized.category || null,
      download_url: normalized.videoUrl || null,
      thumbnail_url: normalized.poster || null,
      description: JSON.stringify(normalized),
    },
  };
}

async function fetchMediaApi(
  init?: RequestInit,
  queryParams?: Record<string, string>
): Promise<{ ok: boolean; status: number; data: unknown; rawText: string }> {
  const url = new URL(MEDIA_POSTS_API_URL);
  if (queryParams) {
    for (const [k, v] of Object.entries(queryParams)) {
      url.searchParams.set(k, v);
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url.toString(), {
      ...init,
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(init?.headers || {}),
      },
    });

    const rawText = await res.text();
    let data: unknown = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = null;
    }

    return { ok: res.ok, status: res.status, data, rawText };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function readPostsFromMediaApi(): Promise<{
  posts: AdminPost[];
  persistent: boolean;
  warning?: string;
}> {
  const res = await fetchMediaApi({ method: "GET" });

  if (!res.ok) {
    const errMsg =
      res.data && typeof res.data === "object" && "error" in res.data
        ? String((res.data as { error?: unknown }).error)
        : cleanErrorMessage(res.rawText, res.status);

    return {
      posts: [],
      persistent: false,
      warning: errMsg,
    };
  }

  const obj =
    res.data && typeof res.data === "object"
      ? (res.data as { posts?: unknown })
      : null;

  const rawList = Array.isArray(obj?.posts)
    ? obj.posts
    : Array.isArray(res.data)
    ? res.data
    : [];

  const posts = rawList
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .map((item) => {
      if (
        "download_url" in item ||
        "thumbnail_url" in item ||
        "created_at" in item
      ) {
        return rowToAdminPost(item as unknown as DbPostRow);
      }
      return adminPostToRow(item as Partial<AdminPost>).normalized;
    });

  return { posts, persistent: true };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
}

export async function GET() {
  try {
    const store = await readPostsFromMediaApi();
    return NextResponse.json(
      {
        posts: store.posts,
        persistent: store.persistent,
        ...(store.warning ? { warning: store.warning } : {}),
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Imeshindwa kusoma machapisho.";
    return NextResponse.json(
      { error: message, posts: [], persistent: false },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (Array.isArray(body?.posts)) {
      const incomingList = body.posts.filter(
        (item: unknown): item is Partial<AdminPost> =>
          Boolean(item && typeof item === "object")
      );

      for (const item of incomingList) {
        const { row } = adminPostToRow(item);
        const insRes = await fetchMediaApi({
          method: "POST",
          body: JSON.stringify(row),
        });

        if (!insRes.ok) {
          const errMsg =
            insRes.data && typeof insRes.data === "object" && "error" in insRes.data
              ? String((insRes.data as { error?: unknown }).error)
              : cleanErrorMessage(insRes.rawText, insRes.status);
          return NextResponse.json(
            { error: errMsg },
            { status: 502, headers: NO_STORE_HEADERS }
          );
        }
      }

      const latest = await readPostsFromMediaApi();
      return NextResponse.json(
        {
          posts: latest.posts,
          persistent: true,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const rawPost =
      body?.post && typeof body.post === "object" ? body.post : body;

    if (rawPost && typeof rawPost === "object" && "title" in rawPost) {
      const { normalized, row } = adminPostToRow(rawPost as Partial<AdminPost>);

      const insRes = await fetchMediaApi({
        method: "POST",
        body: JSON.stringify(row),
      });

      if (!insRes.ok) {
        const errMsg =
          insRes.data && typeof insRes.data === "object" && "error" in insRes.data
            ? String((insRes.data as { error?: unknown }).error)
            : cleanErrorMessage(insRes.rawText, insRes.status);
        return NextResponse.json(
          { error: errMsg },
          { status: 502, headers: NO_STORE_HEADERS }
        );
      }

      const latest = await readPostsFromMediaApi();
      return NextResponse.json(
        {
          post: normalized,
          posts: latest.posts,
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
      err instanceof Error ? err.message : "Imeshindwa kusoma ombi la POST";
    return NextResponse.json(
      { error: message },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}

async function handleUpdatePost(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const queryId = searchParams.get("id")?.trim() || "";
    const body = await request.json();
    const rawPost =
      body?.post && typeof body.post === "object" ? body.post : body;
    const id = String(rawPost?.id ?? queryId ?? "").trim();

    if (!id) {
      return NextResponse.json(
        { error: "ID ya chapisho inahitajika kwa kusasisha" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { normalized, row } = adminPostToRow(
      rawPost as Partial<AdminPost>,
      id
    );

    const updRes = await fetchMediaApi(
      {
        method: "PUT",
        body: JSON.stringify(row),
      },
      { id }
    );

    if (!updRes.ok) {
      const errMsg =
        updRes.data && typeof updRes.data === "object" && "error" in updRes.data
          ? String((updRes.data as { error?: unknown }).error)
          : cleanErrorMessage(updRes.rawText, updRes.status);
      return NextResponse.json(
        { error: errMsg },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    const latest = await readPostsFromMediaApi();
    return NextResponse.json(
      {
        post: normalized,
        posts: latest.posts,
        persistent: true,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Imeshindwa kusasisha chapisho";
    return NextResponse.json(
      { error: message },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(request: Request) {
  return handleUpdatePost(request);
}

export async function PUT(request: Request) {
  return handleUpdatePost(request);
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { error: "ID ya chapisho inahitajika" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const delRes = await fetchMediaApi({ method: "DELETE" }, { id });

    if (!delRes.ok) {
      const errMsg =
        delRes.data && typeof delRes.data === "object" && "error" in delRes.data
          ? String((delRes.data as { error?: unknown }).error)
          : cleanErrorMessage(delRes.rawText, delRes.status);
      return NextResponse.json(
        { error: errMsg },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    const latest = await readPostsFromMediaApi();
    return NextResponse.json(
      {
        deletedId: id,
        posts: latest.posts,
        persistent: true,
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
