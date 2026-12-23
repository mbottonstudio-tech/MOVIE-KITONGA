import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type KvNamespaceLike = {
  get: (key: string, type?: "text" | "json") => Promise<unknown>;
  put: (
    key: string,
    value: string,
    opts?: { expirationTtl?: number }
  ) => Promise<void>;
};

type CloudflareEnvWithKv = {
  MOVIE_KITONGA_KV?: KvNamespaceLike;
  PAYMENTS_KV?: KvNamespaceLike;
  ORDERS_KV?: KvNamespaceLike;
  KV?: KvNamespaceLike;
};

async function getKvBinding(): Promise<KvNamespaceLike | null> {
  try {
    const mod = await import("@opennextjs/cloudflare");
    const ctx = await mod.getCloudflareContext({ async: true });
    const env = ctx?.env as CloudflareEnvWithKv | undefined;
    const binding =
      env?.MOVIE_KITONGA_KV ||
      env?.PAYMENTS_KV ||
      env?.ORDERS_KV ||
      env?.KV;
    if (
      binding &&
      typeof binding.get === "function" &&
      typeof binding.put === "function"
    ) {
      return binding;
    }
  } catch {
    // Fallback outside OpenNext async context
  }

  const g = globalThis as unknown as {
    MOVIE_KITONGA_KV?: KvNamespaceLike;
    __env?: CloudflareEnvWithKv;
  };
  return g.MOVIE_KITONGA_KV || g.__env?.MOVIE_KITONGA_KV || null;
}

export async function GET() {
  const kv = await getKvBinding();
  return NextResponse.json(
    { ok: true, hasKv: Boolean(kv), bindingName: "MOVIE_KITONGA_KV" },
    { status: 200 }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderId = String(body?.orderId || `MK_${Date.now()}`).trim();
    const amount = Math.max(0, Math.round(Number(body?.amount || 0)));
    const fallbackPaymentLink = String(body?.fallbackPaymentLink || "").trim();
    const postId = String(body?.postId || body?.movieId || "").trim();
    const customerRef = String(body?.customerRef || "").trim();

    if (amount <= 0) {
      return NextResponse.json({ error: "Invalid amount" }, { status: 400 });
    }

    const kv = await getKvBinding();
    if (kv) {
      const ttl = { expirationTtl: 60 * 60 * 24 * 7 };
      const pendingRecord = JSON.stringify({
        orderId,
        postId: postId || undefined,
        customerRef: customerRef || undefined,
        expectedAmountTzs: amount,
        amountPaidTzs: 0,
        status: "pending",
        unlocked: false,
        paid: false,
        createdAt: Date.now(),
      });

      const normOrderId = orderId.toLowerCase();
      const writes: Promise<void>[] = [
        kv.put(`order:${orderId}`, pendingRecord, ttl),
        kv.put(`order:${normOrderId}`, pendingRecord, ttl),
      ];

      if (customerRef) {
        const normRef = customerRef.toLowerCase();
        writes.push(
          kv.put(`order_ref:${customerRef}`, pendingRecord, ttl),
          kv.put(`order_ref:${normRef}`, pendingRecord, ttl)
        );
      }

      await Promise.all(writes);
    }

    return NextResponse.json({
      orderId,
      customerRef: customerRef || undefined,
      amount,
      checkoutUrl: fallbackPaymentLink || null,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }
}
