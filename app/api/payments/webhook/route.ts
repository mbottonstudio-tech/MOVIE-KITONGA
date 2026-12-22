import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type KvNamespaceLike = {
  get: (key: string, type?: "text" | "json") => Promise<unknown>;
  put: (key: string, value: string) => Promise<void>;
};

type OrderRecord = {
  orderId: string;
  postId?: string;
  customerRef?: string;
  expectedAmountTzs?: number;
  amountPaidTzs: number;
  status: string;
  unlocked: boolean;
  paid: boolean;
  videoUrl?: string;
  updatedAt: number;
};

function getKvBinding(): KvNamespaceLike | null {
  const g = globalThis as Record<string, unknown>;
  const candidates = [
    g.__env,
    (g as { env?: Record<string, unknown> }).env,
    (g as { process?: { env?: Record<string, unknown> } }).process?.env,
  ];

  for (const bag of candidates) {
    if (!bag || typeof bag !== "object") continue;
    const record = bag as Record<string, unknown>;
    for (const key of ["PAYMENTS_KV", "ORDERS_KV", "KV", "MOVIE_KITONGA_KV"]) {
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

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const orderId = String(
      body.orderId || body.reference || body.order_id || ""
    ).trim();
    const postId = String(body.postId || body.videoId || "").trim();
    const customerRef = String(body.customerRef || "").trim();
    const status = String(
      body.status || body.paymentStatus || ""
    ).toUpperCase();
    const amountPaid = Number(
      body.amountPaid ?? body.amount ?? body.totalAmount ?? 0
    );

    if (!orderId) {
      return NextResponse.json(
        { ok: false, unlocked: false, reason: "orderId inahitajika" },
        { status: 400 }
      );
    }

    const kv = getKvBinding();
    const kvKey = `order:${orderId}`;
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

    if (isCompleted && isExactAmount) {
      const record: OrderRecord = {
        orderId,
        postId: postId || existing?.postId,
        customerRef: customerRef || existing?.customerRef,
        expectedAmountTzs:
          Number.isFinite(expectedAmount) && expectedAmount > 0
            ? Math.round(expectedAmount)
            : Math.round(amountPaid),
        amountPaidTzs: Math.round(amountPaid),
        status: "paid_exact",
        unlocked: true,
        paid: true,
        videoUrl: existing?.videoUrl,
        updatedAt: Date.now(),
      };

      if (kv) {
        await kv.put(kvKey, JSON.stringify(record));
      }

      return NextResponse.json({
        ok: true,
        unlocked: true,
        paid: true,
        orderId,
        postId: record.postId,
        amountPaidTzs: record.amountPaidTzs,
      });
    }

    const rejectedRecord: OrderRecord = {
      orderId,
      postId: postId || existing?.postId,
      customerRef: customerRef || existing?.customerRef,
      expectedAmountTzs: expectedAmount,
      amountPaidTzs: Number.isFinite(amountPaid) ? Math.round(amountPaid) : 0,
      status: "rejected",
      unlocked: false,
      paid: false,
      videoUrl: existing?.videoUrl,
      updatedAt: Date.now(),
    };

    if (kv) {
      await kv.put(kvKey, JSON.stringify(rejectedRecord));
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
