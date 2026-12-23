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
  INFINITYPAY_API_KEY?: string;
  INFINITYPAY_VERIFY_URL?: string;
};

type CachedOrderPayload = {
  paid?: boolean;
  unlocked?: boolean;
  status?: string;
  videoUrl?: string;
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
    __env?: CloudflareEnvWithKV;
  };

  return {
    MOVIE_KITONGA_KV: g.MOVIE_KITONGA_KV || g.__env?.MOVIE_KITONGA_KV,
    INFINITYPAY_API_KEY: g.__env?.INFINITYPAY_API_KEY,
    INFINITYPAY_VERIFY_URL: g.__env?.INFINITYPAY_VERIFY_URL,
  };
}

function isPaidStatus(statusVal: unknown): boolean {
  const s = String(statusVal || "").trim().toUpperCase();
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

export async function GET() {
  const env = await getCloudflareEnv();
  const apiKey =
    env.INFINITYPAY_API_KEY?.trim() ||
    process.env.INFINITYPAY_API_KEY?.trim() ||
    "";
  const kv = env.MOVIE_KITONGA_KV || null;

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

    const body = await req.json();
    const orderId = String(body?.orderId || "").trim();
    const customerRef = String(body?.customerRef || "").trim();
    const phone = String(body?.phone || "").trim();
    const movieId = String(body?.movieId || "").trim();

    const rawCandidates = [orderId, customerRef, phone].filter(Boolean);
    if (rawCandidates.length === 0) {
      return NextResponse.json(
        { paid: false, unlocked: false, status: "MISSING_REFERENCE" },
        { status: 400 }
      );
    }

    const kv = env.MOVIE_KITONGA_KV || null;

    if (kv) {
      for (const ref of rawCandidates) {
        const lower = normalizeRef(ref);
        const keysToCheck = [
          `paid_order:${ref}`,
          `paid_order:${lower}`,
          `order:${ref}`,
          `order:${lower}`,
          movieId ? `paid_movie:${movieId}:${lower}` : "",
        ].filter(Boolean);

        for (const k of keysToCheck) {
          const cached = parseCachedPayment(await kv.get(k));
          if (cached) {
            return NextResponse.json(
              {
                paid: true,
                unlocked: true,
                status: "PAID",
                matchedRef: ref,
                videoUrl: cached.videoUrl ?? null,
                source: "kv",
              },
              { status: 200 }
            );
          }
        }
      }
    }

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

    let lastStatus = "PENDING";

    // Angalia orderId / customerRef kwanza kabla ya phone
    const orderedCandidates = [orderId, customerRef, phone].filter(Boolean);

    for (const ref of orderedCandidates) {
      const res = await fetch(`${verifyUrl}/${encodeURIComponent(ref)}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      });

      if (!res.ok) continue;

      const data = await res.json();
      const status =
        data?.status ??
        data?.data?.status ??
        data?.collection?.status ??
        "PENDING";

      lastStatus = String(status).toUpperCase();

      if (isPaidStatus(status)) {
        const videoUrl =
          data?.videoUrl ??
          data?.data?.videoUrl ??
          data?.collection?.videoUrl ??
          null;

        if (kv) {
          const payload = JSON.stringify({
            paid: true,
            unlocked: true,
            paidAt: Date.now(),
            status: lastStatus,
            movieId: movieId || undefined,
            videoUrl,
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
          },
          { status: 200 }
        );
      }
    }

    return NextResponse.json(
      { paid: false, unlocked: false, status: lastStatus },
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
