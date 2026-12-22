import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type KvNamespaceLike = {
  get: (key: string, type?: "text" | "json") => Promise<unknown>;
  put: (
    key: string,
    value: string,
    opts?: { expirationTtl?: number }
  ) => Promise<void>;
};

type OrderRecord = {
  orderId: string;
  postId?: string;
  customerRef?: string;
  phone?: string;
  expectedAmountTzs?: number;
  amountPaidTzs: number;
  status: string;
  unlocked: boolean;
  paid: boolean;
  videoUrl?: string;
  updatedAt: number;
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

  const g = globalThis as Record<string, unknown>;
  const candidates = [
    g.__env,
    (g as { env?: Record<string, unknown> }).env,
    (g as { process?: { env?: Record<string, unknown> } }).process?.env,
  ];

  for (const bag of candidates) {
    if (!bag || typeof bag !== "object") continue;
    const record = bag as Record<string, unknown>;
    for (const key of ["MOVIE_KITONGA_KV", "PAYMENTS_KV", "ORDERS_KV", "KV"]) {
      const binding = record[key] as KvNamespaceLike | undefined;
      if (
        binding &&
        typeof binding.get === "function" &&
        typeof binding.put === "function"
      ) {
        return binding;
      }
    }
  }
  return null;
}

function normalizeRef(raw: string): string {
  return raw.trim().toLowerCase();
}

export async function GET() {
  const kv = await getKvBinding();
  return NextResponse.json(
    { ok: true, hasKv: Boolean(kv), bindingName: "MOVIE_KITONGA_KV" },
    { status: 200 }
  );
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const orderId = String(
      body.orderId || body.reference || body.order_id || ""
    ).trim();
    const postId = String(
      body.postId || body.movieId || body.videoId || ""
    ).trim();
    const customerRef = String(
      body.customerRef || body.customer_ref || ""
    ).trim();
    const phone = String(body.phone || body.msisdn || "").trim();
    const status = String(
      body.status || body.paymentStatus || ""
    ).toUpperCase();
    const amountPaid = Number(
      body.amountPaid ?? body.amount ?? body.totalAmount ?? 0
    );
    const videoUrl =
      typeof body.videoUrl === "string" ? body.videoUrl.trim() : undefined;

    const primaryRef = orderId || customerRef || phone;
    if (!primaryRef) {
      return NextResponse.json(
        { ok: false, unlocked: false, reason: "orderId inahitajika" },
        { status: 400 }
      );
    }

    const kv = await getKvBinding();
    const kvKey = `order:${primaryRef}`;
    let existing: OrderRecord | null = null;

    if (kv) {
      try {
        existing = (await kv.get(kvKey, "json")) as OrderRecord | null;
      } catch {
        existing = null;
      }
    }

    const expectedAmount = Number(
      existing?.expectedAmountTzs ?? body.expectedAmountTzs ?? amountPaid
    );

    const isCompleted = [
      "COMPLETED",
      "PAID",
      "SUCCESS",
      "SUCCEEDED",
      "SETTLED",
    ].includes(status);

    const isExactAmount =
      Number.isFinite(amountPaid) &&
      amountPaid > 0 &&
      (!Number.isFinite(expectedAmount) ||
        expectedAmount <= 0 ||
        Math.round(amountPaid) === Math.round(expectedAmount));

    const ttl = { expirationTtl: 60 * 60 * 24 * 30 };

    if (isCompleted && isExactAmount) {
      const record: OrderRecord = {
        orderId: primaryRef,
        postId: postId || existing?.postId,
        customerRef: customerRef || existing?.customerRef,
        phone: phone || existing?.phone,
        expectedAmountTzs:
          Number.isFinite(expectedAmount) && expectedAmount > 0
            ? Math.round(expectedAmount)
            : Math.round(amountPaid),
        amountPaidTzs: Math.round(amountPaid),
        status: "paid_exact",
        unlocked: true,
        paid: true,
        videoUrl: videoUrl || existing?.videoUrl,
        updatedAt: Date.now(),
      };

      if (kv) {
        const serialized = JSON.stringify(record);
        const refs = [orderId, customerRef, phone].filter(Boolean);
        const writes: Promise<void>[] = [
          kv.put(kvKey, serialized, ttl),
          ...refs.flatMap((ref) => [
            kv.put(`paid_order:${ref}`, serialized, ttl),
            kv.put(`paid_order:${normalizeRef(ref)}`, serialized, ttl),
            postId
              ? kv.put(
                  `paid_movie:${postId}:${normalizeRef(ref)}`,
                  serialized,
                  ttl
                )
              : Promise.resolve(),
          ]),
        ];
        await Promise.all(writes);
      }

      return NextResponse.json({
        ok: true,
        unlocked: true,
        paid: true,
        orderId: primaryRef,
        postId: record.postId,
        amountPaidTzs: record.amountPaidTzs,
      });
    }

    const rejectedRecord: OrderRecord = {
      orderId: primaryRef,
      postId: postId || existing?.postId,
      customerRef: customerRef || existing?.customerRef,
      phone: phone || existing?.phone,
      expectedAmountTzs: expectedAmount,
      amountPaidTzs: Number.isFinite(amountPaid) ? Math.round(amountPaid) : 0,
      status: "rejected",
      unlocked: false,
      paid: false,
      videoUrl: videoUrl || existing?.videoUrl,
      updatedAt: Date.now(),
    };

    if (kv) {
      await kv.put(kvKey, JSON.stringify(rejectedRecord), ttl);
    }

    return NextResponse.json(
      {
        ok: false,
        unlocked: false,
        expectedAmountTzs: expectedAmount,
        amountPaidTzs: rejectedRecord.amountPaidTzs,
        reason: `Lipia ${expectedAmount} TZS kamili (kisizidi wala kisipungue).`,
      },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, unlocked: false, reason: "Taarifa ya webhook si sahihi" },
      { status: 400 }
    );
  }
}
