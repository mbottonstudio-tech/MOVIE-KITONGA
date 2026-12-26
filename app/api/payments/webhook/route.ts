import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type KVNamespaceLike = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
};

type OrderRecord = {
  orderId: string;
  amount: number;
  currency?: string;
  movieId?: string;
  movieIds?: string[];
  status?: string;
};

type WebhookPayload = {
  event_id?: string;
  orderId?: string;
  order_id?: string;
  transaction_id?: string;
  status?: string;
  amount?: number | string;
  movieId?: string;
  movieIds?: string[];
};

const PAID_TTL_SECONDS = 60 * 60 * 24 * 30;
const EVENT_TTL_SECONDS = 60 * 60 * 24 * 7;

function getKV(): KVNamespaceLike | null {
  try {
    const ctx = getCloudflareContext();
    const env = ctx?.env as Record<string, unknown> | undefined;
    return (env?.MK_KV as KVNamespaceLike | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const ctx = getCloudflareContext();
  const env = ctx?.env as Record<string, string | undefined> | undefined;
  const expectedSecret = env?.PAYMENT_WEBHOOK_SECRET || "";
  const secret = req.headers.get("x-webhook-secret") || "";

  if (!expectedSecret || secret !== expectedSecret) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const kv = getKV();
  if (!kv) {
    return NextResponse.json(
      { ok: false, error: "MK_KV binding missing" },
      { status: 500 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as WebhookPayload;
  const orderId = String(body.orderId || body.order_id || "").trim();
  const status = String(body.status || "").toUpperCase();
  const eventId = String(body.event_id || body.transaction_id || "").trim();

  if (!orderId) {
    return NextResponse.json({ ok: false, error: "orderId required" }, { status: 400 });
  }

  if (eventId) {
    const seen = await kv.get(`MK_EVT:${eventId}`);
    if (seen) {
      return NextResponse.json({ ok: true, duplicate: true, orderId });
    }
    await kv.put(`MK_EVT:${eventId}`, "1", { expirationTtl: EVENT_TTL_SECONDS });
  }

  if (status !== "PAID" && status !== "COMPLETED" && status !== "SUCCESS") {
    return NextResponse.json({ ok: true, ignored: true, orderId, status });
  }

  const existingOrderRaw = await kv.get(`MK_ORDER:${orderId}`);
  const existingOrder = existingOrderRaw ? (JSON.parse(existingOrderRaw) as OrderRecord) : null;

  const incomingAmount = Number(body.amount ?? existingOrder?.amount ?? 0);
  if (existingOrder && existingOrder.amount > 0 && incomingAmount !== existingOrder.amount) {
    return NextResponse.json(
      { ok: false, error: "Amount mismatch", expected: existingOrder.amount, received: incomingAmount },
      { status: 409 }
    );
  }

  const record = {
    orderId,
    status: "PAID",
    amount: incomingAmount,
    movieId: body.movieId ? String(body.movieId) : existingOrder?.movieId,
    movieIds: Array.isArray(body.movieIds)
      ? body.movieIds.map(String)
      : existingOrder?.movieIds,
    paidAt: Date.now(),
  };

  await kv.put(`MK_PAID:${orderId}`, JSON.stringify(record), {
    expirationTtl: PAID_TTL_SECONDS,
  });

  if (existingOrder) {
    await kv.put(
      `MK_ORDER:${orderId}`,
      JSON.stringify({ ...existingOrder, status: "PAID", paidAt: record.paidAt }),
      { expirationTtl: PAID_TTL_SECONDS }
    );
  }

  return NextResponse.json({ ok: true, orderId, status: "PAID" });
}
