import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type KVNamespaceLike = {
  get: (key: string) => Promise<string | null>;
  put: (
    key: string,
    value: string,
    opts?: { expirationTtl?: number }
  ) => Promise<void>;
};

type CloudflareEnvWithKV = {
  MOVIE_KITONGA_KV?: KVNamespaceLike;
  PAYMENTS_KV?: KVNamespaceLike;
  ORDERS_KV?: KVNamespaceLike;
  KV?: KVNamespaceLike;
  INFINITYPAY_API_KEY?: string;
  INFINITYPAY_VERIFY_URL?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
};

type CachedOrderPayload = {
  paid?: boolean;
  unlocked?: boolean;
  status?: string;
  videoUrl?: string;
  movieId?: string;
  postId?: string;
  videoId?: string;
  expectedAmountTzs?: number;
  amountPaidTzs?: number;
};

async function getCloudflareEnv(): Promise<CloudflareEnvWithKV> {
  try {
    const mod = await import("@opennextjs/cloudflare");
    const ctx = await mod.getCloudflareContext({ async: true });
    if (ctx?.env && typeof ctx.env === "object") {
      return ctx.env as CloudflareEnvWithKV;
    }
  } catch {
    // Fallback outside OpenNext async context
  }

  const g = globalThis as unknown as {
    MOVIE_KITONGA_KV?: KVNamespaceLike;
    PAYMENTS_KV?: KVNamespaceLike;
    ORDERS_KV?: KVNamespaceLike;
    KV?: KVNamespaceLike;
    __env?: CloudflareEnvWithKV;
  };

  return {
    MOVIE_KITONGA_KV:
      g.MOVIE_KITONGA_KV ||
      g.PAYMENTS_KV ||
      g.ORDERS_KV ||
      g.KV ||
      g.__env?.MOVIE_KITONGA_KV,
    INFINITYPAY_API_KEY: g.__env?.INFINITYPAY_API_KEY,
    INFINITYPAY_VERIFY_URL: g.__env?.INFINITYPAY_VERIFY_URL,
    SUPABASE_URL: g.__env?.SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_URL: g.__env?.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: g.__env?.SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_ANON_KEY: g.__env?.SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: g.__env?.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

function getKv(env: CloudflareEnvWithKV): KVNamespaceLike | null {
  return (
    env.MOVIE_KITONGA_KV ||
    env.PAYMENTS_KV ||
    env.ORDERS_KV ||
    env.KV ||
    null
  );
}

function isPaidStatus(statusVal: unknown): boolean {
  const s = String(statusVal || "")
    .trim()
    .toUpperCase();
  return [
    "SUCCESS",
    "SUCCEEDED",
    "PAID",
    "PAID_EXACT",
    "COMPLETED",
    "SETTLED",
  ].includes(s);
}

function normalizeRef(raw: string): string {
  return raw.trim().toLowerCase();
}

function parseCachedPayment(raw: string | null): CachedOrderPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as CachedOrderPayload;
    const statusUpper = String(parsed?.status || "").trim().toUpperCase();
    if (
      statusUpper === "AMOUNT_MISMATCH" ||
      statusUpper === "REJECTED" ||
      statusUpper === "FAILED"
    ) {
      return null;
    }

    const hasExactAmountCheck =
      typeof parsed?.expectedAmountTzs === "number" &&
      parsed.expectedAmountTzs > 0 &&
      typeof parsed?.amountPaidTzs === "number" &&
      parsed.amountPaidTzs > 0;

    if (hasExactAmountCheck && parsed.amountPaidTzs !== parsed.expectedAmountTzs) {
      return null;
    }

    if (
      parsed?.paid === true ||
      parsed?.unlocked === true ||
      isPaidStatus(parsed?.status)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchVideoUrlFromSupabase(
  env: CloudflareEnvWithKV,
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
        const url = `${supabaseUrl}/rest/v1/${table}?${filter}&select=video_url,videoUrl,drive_url&limit=1`;

        const res = await fetch(url, {
          method: "GET",
          headers: {
            apikey: apiKey,
            Authorization: `Bearer ${apiKey}`,
          },
          cache: "no-store",
        });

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
        // Endelea kujaribu jedwali linalofuata
      }
    }
  }

  return null;
}

export async function GET() {
  const env = await getCloudflareEnv();
  const apiKey =
    env.INFINITYPAY_API_KEY?.trim() ||
    process.env.INFINITYPAY_API_KEY?.trim() ||
    "";
  const kv = getKv(env);

  return NextResponse.json(
    {
      ok: true,
      hasApiKey: Boolean(apiKey),
      hasKv: Boolean(kv),
      bindingName: "MOVIE_KITONGA_KV",
    },
    { status: 200 }
  );
}

export async function POST(req: NextRequest) {
  try {
    const env = await getCloudflareEnv();
    const apiKey =
      env.INFINITYPAY_API_KEY?.trim() ||
      process.env.INFINITYPAY_API_KEY?.trim() ||
      "";
    const verifyUrl = (
      env.INFINITYPAY_VERIFY_URL?.trim() ||
      process.env.INFINITYPAY_VERIFY_URL?.trim() ||
      "https://api.infinitypay.me/v1/collections"
    ).replace(/\/+$/, "");

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const orderId = String(body?.orderId || body?.reference || "").trim();
    const customerRef = String(
      body?.customerRef || body?.customer_ref || ""
    ).trim();
    const phone = String(body?.phone || body?.msisdn || "").trim();
    const movieId = String(
      body?.movieId || body?.postId || body?.videoId || ""
    ).trim();

    const orderedRefs = Array.from(
      new Set([orderId, customerRef, phone].filter(Boolean))
    );

    if (orderedRefs.length === 0) {
      return NextResponse.json(
        { paid: false, unlocked: false, status: "MISSING_REFERENCE" },
        { status: 400 }
      );
    }

    const kv = getKv(env);

    // 1. Kwanza angalia KV cache (orderId / customerRef kwanza, kisha phone)
    if (kv) {
      for (const ref of orderedRefs) {
        const lower = normalizeRef(ref);
        const keysToCheck = [
          `paid_order:${ref}`,
          `paid_order:${lower}`,
          `order:${ref}`,
          `order:${lower}`,
          `order_ref:${ref}`,
          `order_ref:${lower}`,
          movieId ? `paid_movie:${movieId}:${lower}` : "",
          movieId ? `paid_movie:${normalizeRef(movieId)}:${lower}` : "",
        ].filter(Boolean);

        for (const k of Array.from(new Set(keysToCheck))) {
          const cached = parseCachedPayment(await kv.get(k));
          if (cached) {
            const effectiveMovieId =
              movieId ||
              cached.movieId ||
              cached.postId ||
              cached.videoId ||
              "";
            const videoUrl =
              (typeof cached.videoUrl === "string" && cached.videoUrl.trim()) ||
              (await fetchVideoUrlFromSupabase(env, effectiveMovieId)) ||
              null;

            return NextResponse.json(
              {
                paid: true,
                unlocked: true,
                status: "PAID",
                matchedRef: ref,
                matchedKey: k,
                videoUrl,
                needsVideoLookup: !videoUrl,
                source: "kv",
              },
              { status: 200 }
            );
          }
        }
      }
    }

    // 2. Kama hakuna API key, rudi na taarifa ya wazi
    if (!apiKey) {
      return NextResponse.json(
        {
          paid: false,
          unlocked: false,
          status: "CONFIG_REQUIRED",
          message: "Add INFINITYPAY_API_KEY in Cloudflare Workers secrets.",
        },
        { status: 200 }
      );
    }

    // 3. Hakiki moja kwa moja kwenye InfinityPay
    let lastStatus = "PENDING";
    let lastHttpStatus: number | null = null;

    for (const ref of orderedRefs) {
      const res = await fetch(`${verifyUrl}/${encodeURIComponent(ref)}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      });

      lastHttpStatus = res.status;
      if (!res.ok) continue;

      const data = (await res.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const nested =
        (data?.data as Record<string, unknown> | undefined) ||
        (data?.collection as Record<string, unknown> | undefined) ||
        {};

      const status = data?.status ?? nested?.status ?? "PENDING";
      lastStatus = String(status).toUpperCase();

      if (isPaidStatus(status)) {
        const apiVideoUrl =
          (typeof data?.videoUrl === "string" && data.videoUrl.trim()) ||
          (typeof nested?.videoUrl === "string" && nested.videoUrl.trim()) ||
          null;

        const videoUrl =
          apiVideoUrl ||
          (await fetchVideoUrlFromSupabase(env, movieId)) ||
          null;

        if (kv) {
          const payload = JSON.stringify({
            paid: true,
            unlocked: true,
            paidAt: Date.now(),
            status: lastStatus,
            movieId: movieId || undefined,
            videoUrl: videoUrl || undefined,
          });
          const ttl = { expirationTtl: 60 * 60 * 24 * 30 };

          await Promise.all([
            kv.put(`paid_order:${ref}`, payload, ttl),
            kv.put(`paid_order:${normalizeRef(ref)}`, payload, ttl),
            movieId
              ? kv.put(
                  `paid_movie:${movieId}:${normalizeRef(ref)}`,
                  payload,
                  ttl
                )
              : Promise.resolve(),
          ]);
        }

        return NextResponse.json(
          {
            paid: true,
            unlocked: true,
            status: lastStatus,
            matchedRef: ref,
            videoUrl,
            needsVideoLookup: !videoUrl,
            source: "infinitypay",
          },
          { status: 200 }
        );
      }
    }

    return NextResponse.json(
      {
        paid: false,
        unlocked: false,
        status: lastStatus,
        upstreamHttpStatus: lastHttpStatus,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("verify-payment error:", err);
    return NextResponse.json(
      { paid: false, unlocked: false, status: "ERROR" },
      { status: 200 }
    );
  }
}
