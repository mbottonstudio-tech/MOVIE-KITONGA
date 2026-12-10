import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export type EpisodeItem = {
  id: string;
  title: string;
  url: string;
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

type DbPostRow = {
  id: string;
  title: string;
  category: string | null;
  download_url: string | null;
  thumbnail_url: string | null;
  description: string | null;
  created_at: string;
};

function getSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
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

  return {
    id: String(payload?.id ?? row.id),
    title: String(payload?.title ?? row.title ?? ""),
    season: String(payload?.season ?? ""),
    year: String(payload?.year ?? ""),
    access: payload?.access === "VIP" ? "VIP" : "Free",
    status: payload?.status === "DRAFT" ? "DRAFT" : "PUBLISHED",
    category: String(payload?.category ?? row.category ?? ""),
    paymentLink: String(payload?.paymentLink ?? ""),
    price: String(payload?.price ?? ""),
    poster: String(payload?.poster ?? row.thumbnail_url ?? ""),
    videoUrl: String(payload?.videoUrl ?? row.download_url ?? ""),
    teaserUrl: String(payload?.teaserUrl ?? ""),
    description: String(payload?.description ?? (payload ? "" : row.description ?? "")),
    featuredTop: Boolean(payload?.featuredTop ?? false),
    episodes: Array.isArray(payload?.episodes) ? payload.episodes : [],
    createdAt: String(payload?.createdAt ?? row.created_at ?? new Date().toISOString()),
  };
}

function adminPostToRow(post: AdminPost) {
  const normalized: AdminPost = {
    id: String(post.id || Date.now()),
    title: String(post.title || "Untitled"),
    season: String(post.season || ""),
    year: String(post.year || ""),
    access: post.access === "VIP" ? "VIP" : "Free",
    status: post.status === "DRAFT" ? "DRAFT" : "PUBLISHED",
    category: String(post.category || ""),
    paymentLink: String(post.paymentLink || ""),
    price: String(post.price || ""),
    poster: String(post.poster || ""),
    videoUrl: String(post.videoUrl || ""),
    teaserUrl: String(post.teaserUrl || ""),
    description: String(post.description || ""),
    featuredTop: Boolean(post.featuredTop ?? false),
    episodes: Array.isArray(post.episodes) ? post.episodes : [],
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
  const supabase = getSupabaseClient();
  if (!supabase) {
    return {
      posts: [],
      persistent: false,
      warning: "NEXT_PUBLIC_SUPABASE_URL au KEY hazijawekwa.",
    };
  }

  const { data, error } = await supabase
    .from("posts")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return {
      posts: [],
      persistent: false,
      warning: error.message,
    };
  }

  const posts = (data ?? []).map((row) => rowToAdminPost(row as DbPostRow));
  return { posts, persistent: true };
}

export async function GET() {
  const store = await readPostsFromSupabase();
  return NextResponse.json(
    {
      posts: store.posts,
      persistent: store.persistent,
      ...(store.warning ? { warning: store.warning } : {}),
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const supabase = getSupabaseClient();

    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase environment variables hazijawekwa kwenye Vercel." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    if (Array.isArray(body?.posts)) {
      const incomingList = body.posts.filter(
        (item: unknown): item is AdminPost =>
          Boolean(item && typeof item === "object")
      );

      const { error: delError } = await supabase.from("posts").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      if (delError) {
        return NextResponse.json({ error: delError.message }, { status: 500, headers: NO_STORE_HEADERS });
      }

      const rows = incomingList.map((item) => adminPostToRow(item).row);
      if (rows.length > 0) {
        const { error: insError } = await supabase.from("posts").insert(rows);
        if (insError) {
          return NextResponse.json({ error: insError.message }, { status: 500, headers: NO_STORE_HEADERS });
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

    if (body?.post && typeof body.post === "object") {
      const { normalized, row } = adminPostToRow({
        ...(body.post as AdminPost),
        id: String((body.post as AdminPost).id ?? Date.now()),
      });

      const { error } = await supabase.from("posts").insert([row]);
      if (error) {
        return NextResponse.json(
          { error: error.message },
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

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { error: "ID ya chapisho inahitajika" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase environment variables hazijawekwa kwenye Vercel." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const { error } = await supabase.from("posts").delete().eq("id", id);
    if (error) {
      return NextResponse.json(
        { error: error.message },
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
