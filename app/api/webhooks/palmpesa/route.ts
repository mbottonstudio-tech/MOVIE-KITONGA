import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getOrder, grantVipAccess, markOrderPaid } from "@/lib/palmpesa";

export const dynamic = "force-dynamic";

type PassPlan = "DAY" | "WEEK" | "MONTH";

type KvNamespaceLike = {
  get: (key: string, type?: "text" | "json") => Promise<unknown>;
  put: (
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ) => Promise<void>;
};

type StoredPassRecord = {
  phone: string;
  plan: PassPlan;
  days: number;
  amount: number;
  expiresAt: number;
  updatedAt: number;
  orderId: string;
};

async function getRuntimeEnv(): Promise<Record<string, unknown>> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    return (ctx?.env || {}) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function getWebhookSecret(): Promise<string> {
  const env = await getRuntimeEnv();
  const val = env.PAYMENT_WEBHOOK_SECRET || env.PALMPESA_WEBHOOK_SECRET;
  if (typeof val === "string" && val.trim()) return val.trim();
  return (
    process.env.PAYMENT_WEBHOOK_SECRET ||
    process.env.PALMPESA_WEBHOOK_SECRET ||
    ""
  ).trim();
}

function normalizePhoneKey(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return `255${digits.slice(1)}`;
  }
  return digits;
}

function resolvePassFromOrder(
  order: Record<string, unknown>,
  paidAmount: number
): { plan: PassPlan; days: number } | null {
  const rawPlan = String(order.planType || order.plan || "").toUpperCase();
  if (rawPlan === "DAY" || rawPlan === "DAILY") return { plan: "DAY", days: 1 };
  if (rawPlan === "WEEK" || rawPlan === "WEEKLY") {
    return { plan: "WEEK", days: 7 };
  }
  if (rawPlan === "MONTH" || rawPlan === "MONTHLY") {
    return { plan: "MONTH", days: 30 };
  }

  const amount = Math.round(paidAmount);
  if (amount === 1500) return { plan: "DAY", days: 1 };
  if (amount === 5000) return { plan: "WEEK", days: 7 };
  if (amount === 15000) return { plan: "MONTH", days: 30 };
  return null;
}

async function saveAllVipPassKv(params: {
  env: Record<string, unknown>;
  phone: string;
  plan: PassPlan;
  days: number;
  amount: number;
  orderId: string;
}): Promise<StoredPassRecord | null> {
  const kv = params.env.MOVIE_KITONGA_KV as KvNamespaceLike | undefined;
  const phoneKey = normalizePhoneKey(params.phone);
  if (!kv || !phoneKey) return null;

  const key = `MK_PASS:${phoneKey}`;
  const now = Date.now();

  let existingExpiresAt = now;
  try {
    const existing = (await kv.get(key, "json")) as StoredPassRecord | null;
    if (existing && Number(existing.expiresAt) > now) {
      existingExpiresAt = Number(existing.expiresAt);
    }
  } catch {}

  const durationMs = params.days * 24 * 60 * 60 * 1000;
  const expiresAt = existingExpiresAt + durationMs;
  const ttlSeconds = Math.max(60, Math.ceil((expiresAt - now) / 1000) + 3600);

  const record: StoredPassRecord = {
    phone: phoneKey,
    plan: params.plan,
    days: params.days,
    amount: params.amount,
    expiresAt,
    updatedAt: now,
    orderId: params.orderId,
  };

  await kv.put(key, JSON.stringify(record), { expirationTtl: ttlSeconds });
  return record;
}

export async function POST(req: NextRequest) {
  const env = await getRuntimeEnv();
  const expectedSecret = await getWebhookSecret();
  const provided = (
    req.headers.get("x-webhook-secret") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    req.nextUrl.searchParams.get("secret") ||
    ""
  ).trim();

  if (!expectedSecret || provided !== expectedSecret) {
    return NextResponse.json({ error: "Unauthorized webhook" }, { status: 401 });
  }

  const payload = await req.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const data = payload as Record<string, unknown>;
  const transactionId = String(
    data.transaction_id || data.order_id || data.reference || ""
  ).trim();
  const status = String(data.status || "").toLowerCase();
  const paidAmount = Number(data.amount ?? data.paid_amount ?? NaN);

  if (!transactionId) {
    return NextResponse.json(
      { error: "Missing transaction_id" },
      { status: 400 }
    );
  }

  const order = await getOrder(transactionId);
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const okStatus =
    status === "completed" || status === "paid" || status === "success";
  if (!okStatus) {
    return NextResponse.json({ received: true, status });
  }

  if (!Number.isFinite(paidAmount) || paidAmount < order.expectedAmount) {
    return NextResponse.json({ error: "Amount mismatch" }, { status: 400 });
  }

  const orderRecord = order as unknown as Record<string, unknown>;
  const passInfo = resolvePassFromOrder(orderRecord, paidAmount);
  const phoneSource = String(
    orderRecord.phone ||
      orderRecord.customerRef ||
      data.phone ||
      order.userId ||
      ""
  );

  let passRecord: StoredPassRecord | null = null;

  if (order.status !== "paid") {
    await markOrderPaid(transactionId);

    if (passInfo) {
      passRecord = await saveAllVipPassKv({
        env,
        phone: phoneSource,
        plan: passInfo.plan,
        days: passInfo.days,
        amount: paidAmount,
        orderId: transactionId,
      });
    } else {
      await grantVipAccess(order.userId, order.videoId);
    }
  }

  return NextResponse.json({
    ok: true,
    unlocked: true,
    accessType: passInfo ? "ALL_VIP_PASS" : "SINGLE_VIDEO",
    plan: passInfo?.plan ?? "SINGLE",
    expiresAt: passRecord?.expiresAt ?? null,
  });
}
