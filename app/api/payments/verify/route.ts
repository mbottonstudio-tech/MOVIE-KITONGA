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

async function getKVBinding(): Promise<KVNamespaceLike | null> {
  try {
    const mod = await import("@opennextjs/cloudflare");
    const maybeCtx = await mod.getCloudflareContext({ async: true });
    const env = maybeCtx?.env as { MOVIE_KITONGA_KV?: KVNamespaceLike } | undefined;
    if (env?.MOVIE_KITONGA_KV) return env.MOVIE_KITONGA_KV;
  } catch {
    // Fallback if not running under OpenNext async context
  }

  const g = globalThis as unknown as {
    MOVIE_KITONGA_KV?: KVNamespaceLike;
    __env?: { MOVIE_KITONGA_KV?: KVNamespaceLike };
  };
  return g.MOVIE_KITONGA_KV || g.__env?.MOVIE_KITONGA_KV || null;
}

function isPaidStatus(statusVal: unknown): boolean {
  const s = String(statusVal || "")
    .trim()
    .toUpperCase();
  return (
    s === "SUCCESS" ||
    s === "SUCCEEDED" ||
    s === "PAID" ||
    s === "COMPLETED" ||
    s === "SETTLED"
  );
}

export async function GET() {
  const hasApiKey = Boolean(process.env.INFINITYPAY_API_KEY?.trim());
  const kv = await getKVBinding();
  return NextResponse.json(
    { ok: true, hasApiKey, hasKv: Boolean(kv) },
    { status: 200 }
  );
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.INFINITYPAY_API_KEY?.trim() || "";
    const verifyUrl = (
      process.env.INFINITYPAY_VERIFY_URL?.trim() ||
      "https://api.infinitypay.me/v1/collections"
    ).replace(/\/+$/, "");

    const body = await req.json();
    const orderId = String(body?.orderId || "").trim();
    const customerRef = String(body?.customerRef || "").trim();
    const phone = String(body?.phone || "").trim();

    const candidates = [orderId, customerRef, phone].filter(Boolean);
    if (candidates.length === 0) {
      return NextResponse.json(
        { paid: false, unlocked: false, status: "MISSING_REFERENCE" },
        { status: 400 }
      );
    }

    const kv = await getKVBinding();
    if (kv) {
      for (const ref of candidates) {
        const cached = await kv.get(`paid_order:${ref}`);
        if (cached) {
          return NextResponse.json(
            {
              paid: true,
              unlocked: true,
              status: "PAID",
              matchedRef: ref,
              source: "kv",
            },
            { status: 200 }
          );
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

    for (const ref of candidates) {
      const lookupId = encodeURIComponent(ref);
      const res = await fetch(`${verifyUrl}/${lookupId}`, {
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
        if (kv) {
          await kv.put(
            `paid_order:${ref}`,
            JSON.stringify({ paidAt: Date.now(), status: lastStatus }),
            { expirationTtl: 60 * 60 * 24 * 30 }
          );
        }
        return NextResponse.json(
          { paid: true, unlocked: true, status: lastStatus, matchedRef: ref },
          { status: 200 }
        );
      }
    }

    return NextResponse.json(
      { paid: false, unlocked: false, status: lastStatus },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { paid: false, unlocked: false, status: "ERROR" },
      { status: 200 }
    );
  }
}
