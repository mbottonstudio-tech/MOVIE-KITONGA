import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getOrder, grantVipAccess, markOrderPaid } from "@/lib/palmpesa";

export const dynamic = "force-dynamic";

async function getWebhookSecret(): Promise<string> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    const env = (ctx?.env || {}) as Record<string, unknown>;
    const val = env.PAYMENT_WEBHOOK_SECRET || env.PALMPESA_WEBHOOK_SECRET;
    if (typeof val === "string" && val.trim()) return val.trim();
  } catch {}
  return (
    process.env.PAYMENT_WEBHOOK_SECRET ||
    process.env.PALMPESA_WEBHOOK_SECRET ||
    ""
  ).trim();
}

export async function POST(req: NextRequest) {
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

  if (order.status !== "paid") {
    await markOrderPaid(transactionId);
    await grantVipAccess(order.userId, order.videoId);
  }

  return NextResponse.json({ ok: true, unlocked: true });
}
