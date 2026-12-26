import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

type KVNamespaceLike = {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ): Promise<void>;
};

type OrderRecord = {
  orderId?: string;
  transactionId?: string;
  postId?: string;
  movieId?: string;
  movieIds?: string[];
  episodeId?: string;
  planType?: "MOVIE" | "DAY" | "WEEK" | "MONTH";
  planDays?: number;
  amount: number;
  currency?: string;
  phone?: string;
  status?: string;
};

type WebhookPayload = {
  event_id?: string;
  orderId?: string;
  order_id?: string;
  transaction_id?: string;
  status?: string;
  amount?: number | string;
  phone?: string;
  payer_phone?: string;
  movieId?: string;
  movieIds?: string[];
};

const PAID_TTL_SECONDS = 60 * 60 * 24 * 30;
const EVENT_TTL_SECONDS = 60 * 60 * 24 * 7;

const PLAN_DAYS_MAP: Record<string, number> = {
  DAY: 1,
  DAILY: 1,
  WEEK: 7,
  WEEKLY: 7,
  MONTH: 30,
  MONTHLY: 30,
};

async function getEnv(): Promise<Record<string, unknown>> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    if (ctx?.env && typeof ctx.env === "object") {
      return ctx.env as Record<string, unknown>;
    }
  } catch {
    try {
      const ctx = getCloudflareContext();
      if (ctx?.env && typeof ctx.env === "object") {
        return ctx.env as Record<string, unknown>;
      }
    } catch {}
  }
  return {};
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return `255${digits.slice(1)}`;
  }
  return digits;
}

function extractSecret(req: NextRequest): string {
  const headerSecret = String(req.headers.get("x-webhook-secret") || "").trim();
  if (headerSecret) return headerSecret;

  const auth = String(req.headers.get("authorization") || "").trim();
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return "";
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    route: "/api/payments/webhook",
    methods: ["POST"],
  });
}

export async function POST(req: NextRequest) {
  const env = await getEnv();
  const expectedSecret = String(env.PAYMENT_WEBHOOK_SECRET || "").trim();
  const secret = extractSecret(req);

  if (expectedSecret && secret !== expectedSecret) {
    console.warn("[webhook] Unauthorized callback attempt");
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const kv =
    (env.MOVIE_KITONGA_KV as KVNamespaceLike | undefined) ||
    (env.MK_KV as KVNamespaceLike | undefined) ||
    null;

  if (!kv) {
    console.error("[webhook] MOVIE_KITONGA_KV binding missing");
    return NextResponse.json(
      { ok: false, error: "MOVIE_KITONGA_KV binding missing" },
      { status: 500 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as WebhookPayload;
  const orderId = String(
    body.orderId || body.order_id || body.transaction_id || ""
  ).trim();
  const status = String(body.status || "").toUpperCase();
  const eventId = String(body.event_id || body.transaction_id || "").trim();

  if (!orderId) {
    return NextResponse.json(
      { ok: false, error: "orderId required" },
      { status: 400 }
    );
  }

  if (eventId) {
    const seen = await kv.get(`MK_EVT:${eventId}`);
    if (seen) {
      return NextResponse.json({ ok: true, duplicate: true, orderId });
    }
    await kv.put(`MK_EVT:${eventId}`, "1", {
      expirationTtl: EVENT_TTL_SECONDS,
    });
  }

  if (status !== "PAID" && status !== "COMPLETED" && status !== "SUCCESS") {
    return NextResponse.json({ ok: true, ignored: true, orderId, status });
  }

  const existingOrderRaw = await kv.get(`MK_ORDER:${orderId}`);
  const existingOrder: OrderRecord | null = existingOrderRaw
    ? (JSON.parse(existingOrderRaw) as OrderRecord)
    : null;

  if (!existingOrder) {
    console.warn("[webhook] MK_ORDER not found for orderId:", orderId);
  }

  const incomingAmount = Number(body.amount ?? existingOrder?.amount ?? 0);
  if (
    existingOrder &&
    existingOrder.amount > 0 &&
    incomingAmount > 0 &&
    incomingAmount !== existingOrder.amount
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: "Amount mismatch",
        expected: existingOrder.amount,
        received: incomingAmount,
      },
      { status: 409 }
    );
  }

  const now = Date.now();
  const phone = normalizePhone(
    String(body.phone || body.payer_phone || existingOrder?.phone || "")
  );
  const planKey = String(existingOrder?.planType || "MOVIE").toUpperCase();
  const planDays =
    Number(existingOrder?.planDays || 0) || PLAN_DAYS_MAP[planKey] || 0;

  const movieId = body.movieId
    ? String(body.movieId)
    : existingOrder?.movieId || existingOrder?.postId;

  const record = {
    orderId,
    status: "PAID",
    amount: incomingAmount || existingOrder?.amount || 0,
    phone: phone || undefined,
    movieId,
    movieIds: Array.isArray(body.movieIds)
      ? body.movieIds.map(String)
      : existingOrder?.movieIds,
    planType: planKey,
    paidAt: now,
  };

  await kv.put(`MK_PAID:${orderId}`, JSON.stringify(record), {
    expirationTtl: PAID_TTL_SECONDS,
  });

  if (existingOrder) {
    await kv.put(
      `MK_ORDER:${orderId}`,
      JSON.stringify({ ...existingOrder, status: "PAID", paidAt: now }),
      { expirationTtl: PAID_TTL_SECONDS }
    );
  }

  if (phone && planDays > 0) {
    const ttlSeconds = planDays * 24 * 60 * 60;
    const expiresAt = now + ttlSeconds * 1000;
    await kv.put(
      `MK_PASS:${phone}`,
      JSON.stringify({
        phone,
        planType: planKey,
        planDays,
        orderId,
        activatedAt: now,
        expiresAt,
      }),
      { expirationTtl: ttlSeconds }
    );
  }

  return NextResponse.json({ ok: true, orderId, status: "PAID" });
}
