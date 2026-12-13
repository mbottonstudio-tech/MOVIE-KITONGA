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

function getSupabaseConfig() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const url = rawUrl.replace(/\/+$/, "");
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    "";

  if (!url || !key) return null;
  return { url, key };
}

function supabaseHeaders(key: string, prefer?: string) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...(prefer ? { Prefer: prefer } : {}),
  };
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

function adminPostToRow(post: Partial<AdminPost>) {
  const access: "Free" | "VIP" = post.access === "VIP" ? "VIP" : "Free";
  const price = String(post.price || "");
  const paymentLink = String(post.paymentLink || "");
  const id = String(post.id || Date.now());

  const normalized: AdminPost = {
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

  return {
    normalized,
    row: {
      title: normalized.title,
      category: normalized.category || null,
      download_url: normalized.videoUrl || null,
      thumbnail_url: normalized.poster || null,
      description: JSON.stringify(normalized),
    },
  };
}

async function readPostsFromSupabase(): Promise<{
  posts: AdminPost[];
  persistent: boolean;
  warning?: string;
}> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return {
      posts: [],
      persistent: false,
      warning: "NEXT_PUBLIC_SUPABASE_URL au KEY hazijawekwa.",
    };
  }

  const res = await fetch(
    `${cfg.url}/rest/v1/posts?select=*&order=created_at.desc`,
    {
      method: "GET",
      headers: supabaseHeaders(cfg.key),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    return {
      posts: [],
      persistent: false,
      warning: errText || `Supabase GET error (${res.status})`,
    };
  }

  const data = (await res.json()) as DbPostRow[];
  const posts = (Array.isArray(data) ? data : []).map((row) =>
    rowToAdminPost(row)
  );
  return { posts, persistent: true };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
}

export async function GET() {
  try {
    const store = await readPostsFromSupabase();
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
    const cfg = getSupabaseConfig();

    if (!cfg) {
      return NextResponse.json(
        { error: "Supabase environment variables hazijawekwa." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    if (Array.isArray(body?.posts)) {
      const incomingList = body.posts.filter(
        (item: unknown): item is Partial<AdminPost> =>
          Boolean(item && typeof item === "object")
      );

      const rows = incomingList.map((item) => adminPostToRow(item).row);

      if (rows.length > 0) {
        const insRes = await fetch(`${cfg.url}/rest/v1/posts`, {
          method: "POST",
          headers: supabaseHeaders(cfg.key, "return=minimal"),
          body: JSON.stringify(rows),
          cache: "no-store",
        });

        if (!insRes.ok) {
          const errText = await insRes.text();
          return NextResponse.json(
            { error: errText || "Imeshindwa kuhifadhi machapisho." },
            { status: 500, headers: NO_STORE_HEADERS }
          );
        }
      }

      const latest = await readPostsFromSupabase();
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
      const { normalized, row } = adminPostToRow({
        ...(rawPost as Partial<AdminPost>),
        id: String((rawPost as Partial<AdminPost>).id ?? Date.now()),
      });

      const insRes = await fetch(`${cfg.url}/rest/v1/posts`, {
        method: "POST",
        headers: supabaseHeaders(cfg.key, "return=minimal"),
        body: JSON.stringify([row]),
        cache: "no-store",
      });

      if (!insRes.ok) {
        const errText = await insRes.text();
        return NextResponse.json(
          { error: errText || "Imeshindwa kuhifadhi chapisho." },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      const latest = await readPostsFromSupabase();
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
    const body = await request.json();
    const cfg = getSupabaseConfig();

    if (!cfg) {
      return NextResponse.json(
        { error: "Supabase environment variables hazijawekwa." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const rawPost =
      body?.post && typeof body.post === "object" ? body.post : body;
    const id = String(rawPost?.id ?? "").trim();

    if (!id) {
      return NextResponse.json(
        { error: "ID ya chapisho inahitajika kwa kusasisha" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { normalized, row } = adminPostToRow({
      ...(rawPost as Partial<AdminPost>),
      id,
    });

    const updRes = await fetch(
      `${cfg.url}/rest/v1/posts?id=eq.${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: supabaseHeaders(cfg.key, "return=minimal"),
        body: JSON.stringify(row),
        cache: "no-store",
      }
    );

    if (!updRes.ok) {
      const errText = await updRes.text();
      return NextResponse.json(
        { error: errText || "Imeshindwa kusasisha chapisho." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const latest = await readPostsFromSupabase();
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

    const cfg = getSupabaseConfig();
    if (!cfg) {
      return NextResponse.json(
        { error: "Supabase environment variables hazijawekwa." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const delRes = await fetch(
      `${cfg.url}/rest/v1/posts?id=eq.${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        headers: supabaseHeaders(cfg.key, "return=minimal"),
        cache: "no-store",
      }
    );

    if (!delRes.ok) {
      const errText = await delRes.text();
      return NextResponse.json(
        { error: errText || "Imeshindwa kufuta chapisho." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const latest = await readPostsFromSupabase();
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
