import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type UnlockedOrderRecord = {
  orderId?: string;
  videoId?: string;
  postId?: string;
  movieId?: string;
  customerRef?: string;
  status?: string;
  unlocked?: boolean;
  paid?: boolean;
  videoUrl?: string;
};

type KvNamespaceLike = {
  get: (key: string, type?: "text" | "json") => Promise<unknown>;
  put?: (
    key: string,
    value: string,
    opts?: { expirationTtl?: number }
  ) => Promise<void>;
};

type CloudflareEnv = {
  MOVIE_KITONGA_KV?: KvNamespaceLike;
  PAYMENTS_KV?: KvNamespaceLike;
  ORDERS_KV?: KvNamespaceLike;
  KV?: KvNamespaceLike;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
};

const PAID_STATUSES = new Set([
  "PAID",
  "PAID_EXACT",
  "COMPLETED",
  "SUCCESS",
  "SUCCEEDED",
  "SETTLED",
]);

async function getCloudflareEnv(): Promise<CloudflareEnv> {
  try {
    const mod = await import("@opennextjs/cloudflare");
    const ctx = await mod.getCloudflareContext({ async: true });
    if (ctx?.env && typeof ctx.env === "object") {
      return ctx.env as CloudflareEnv;
    }
  } catch {
    // Fallback outside OpenNext async context
  }

  const g = globalThis as Record<string, unknown>;
  const candidates = [
    g.__env,
    (g as { env?: Record<string, unknown> }).env,
    (g as { process?: { env?: Record<string, unknown> } }).process?.env,
  ];

  for (const bag of candidates) {
    if (bag && typeof bag === "object") {
      return bag as CloudflareEnv;
    }
  }
  return {};
}

function getKvBinding(env: CloudflareEnv): KvNamespaceLike | null {
  for (const key of [
    "MOVIE_KITONGA_KV",
    "PAYMENTS_KV",
    "ORDERS_KV",
    "KV",
  ] as const) {
    const binding = env[key];
    if (binding && typeof binding.get === "function") {
      return binding;
    }
  }
  return null;
}

function normalizeRef(raw: string): string {
  return raw.trim().toLowerCase();
}

function isPaidRecord(rec: UnlockedOrderRecord | null): boolean {
  if (!rec || typeof rec !== "object") return false;
  if (rec.paid === true || rec.unlocked === true) return true;
  const status = String(rec.status || "").trim().toUpperCase();
  return PAID_STATUSES.has(status);
}

async function fetchVideoUrlFromSupabase(
  env: CloudflareEnv,
  movieId: string
): Promise<string | null> {
  if (!movieId) return null;

  const supabaseUrl = (
    env.SUPABASE_URL ||
    env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");

  const apiKey = (
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (!supabaseUrl || !apiKey) return null;

  const encodedId = encodeURIComponent(movieId);

  for (const table of ["movies", "posts"]) {
    for (const filter of [`id=eq.${encodedId}`, `slug=eq.${encodedId}`]) {
      try {
        const res = await fetch(
          `${supabaseUrl}/rest/v1/${table}?${filter}&select=video_url,videoUrl,drive_url&limit=1`,
          {
            method: "GET",
            headers: {
              apikey: apiKey,
              Authorization: `Bearer ${apiKey}`,
            },
            cache: "no-store",
          }
        );
        if (!res.ok) continue;
        const rows = (await res.json()) as Array<Record<string, unknown>>;
        const row = rows?.[0];
        const found =
          (typeof row?.video_url === "string" && row.video_url.trim()) ||
          (typeof row?.videoUrl === "string" && row.videoUrl.trim()) ||
          (typeof row?.drive_url === "string" && row.drive_url.trim()) ||
          null;
        if (found) return found;
      } catch {
        // Endelea kujaribu
      }
    }
  }
  return null;
}

async function resolvePayment(params: {
  orderId: string;
  customerRef: string;
  phone: string;
  movieId: string;
}) {
  const env = await getCloudflareEnv();
  const kv = getKvBinding(env);

  const refs = Array.from(
    new Set([params.orderId, params.customerRef, params.phone].filter(Boolean))
  );

  let matchedRecord: UnlockedOrderRecord | null = null;

  if (kv && refs.length > 0) {
    const keysToCheck: string[] = [];
    for (const ref of refs) {
      const lower = normalizeRef(ref);
      keysToCheck.push(
        `paid_order:${ref}`,
        `paid_order:${lower}`,
        `order:${ref}`,
        `order:${lower}`
      );
      if (params.movieId) {
        keysToCheck.push(
          `paid_movie:${params.movieId}:${lower}`,
          `paid_movie:${normalizeRef(params.movieId)}:${lower}`
        );
      }
    }

    for (const key of Array.from(new Set(keysToCheck))) {
      try {
        const raw = (await kv.get(key, "json")) as UnlockedOrderRecord | null;
        if (isPaidRecord(raw)) {
          matchedRecord = raw;
          break;
        }
      } catch {
        // Endelea kujaribu key inayofuata
      }
    }
  }

  if (!matchedRecord) {
    return {
      status: 200,
      payload: {
        paid: false,
        unlocked: false,
        videoUrl: null,
        videoId: params.movieId || null,
      },
    };
  }

  const effectiveMovieId =
    params.movieId ||
    matchedRecord.videoId ||
    matchedRecord.postId ||
    matchedRecord.movieId ||
    "";

  const videoUrl =
    (typeof matchedRecord.videoUrl === "string" &&
      matchedRecord.videoUrl.trim()) ||
    (await fetchVideoUrlFromSupabase(env, effectiveMovieId)) ||
    null;

  return {
    status: 200,
    payload: {
      paid: true,
      unlocked: true,
      videoUrl,
      videoId: effectiveMovieId || null,
      orderId: matchedRecord.orderId || params.orderId || null,
    },
  };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const orderId = String(searchParams.get("orderId") || "").trim();
  const customerRef = String(searchParams.get("customerRef") || "").trim();
  const phone = String(searchParams.get("phone") || "").trim();
  const movieId = String(
    searchParams.get("movieId") || searchParams.get("postId") || ""
  ).trim();

  if (!orderId && !customerRef && !phone) {
    return NextResponse.json(
      { paid: false, unlocked: false, videoUrl: null, reason: "orderId inahitajika" },
      { status: 400 }
    );
  }

  const result = await resolvePayment({ orderId, customerRef, phone, movieId });
  return NextResponse.json(result.payload, { status: result.status });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const orderId = String(body.orderId || body.reference || "").trim();
    const customerRef = String(
      body.customerRef || body.customer_ref || ""
    ).trim();
    const phone = String(body.phone || body.msisdn || "").trim();
    const movieId = String(
      body.movieId || body.postId || body.videoId || ""
    ).trim();

    if (!orderId && !customerRef && !phone) {
      return NextResponse.json(
        { paid: false, unlocked: false, videoUrl: null, reason: "orderId inahitajika" },
        { status: 400 }
      );
    }

    const result = await resolvePayment({ orderId, customerRef, phone, movieId });
    return NextResponse.json(result.payload, { status: result.status });
  } catch {
    return NextResponse.json(
      { paid: false, unlocked: false, videoUrl: null, reason: "Invalid request" },
      { status: 400 }
    );
  }
}
