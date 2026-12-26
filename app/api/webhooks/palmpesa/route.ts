import { NextRequest, NextResponse } from "next/server";
import { getOrder, grantVipAccess, markOrderPaid } from "@/lib/palmpesa";

export async function POST(req: NextRequest) {
  const expectedSecret = process.env.PALMPESA_WEBHOOK_SECRET;
  if (expectedSecret) {
    const provided =
      req.headers.get("x-webhook-secret") ||
      req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      "";
    if (provided !== expectedSecret) {
      return NextResponse.json({ error: "Unauthorized webhook" }, { status: 401 });
    }
  }

  const payload = await req.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const data = payload as Record<string, unknown>;
  const transactionId = String(data.transaction_id || data.reference || "").trim();
  const status = String(data.status || "").toLowerCase();
  const paidAmount = Number(data.amount ?? data.paid_amount ?? NaN);

  if (!transactionId) {
    return NextResponse.json({ error: "Missing transaction_id" }, { status: 400 });
  }

  const order = await getOrder(transactionId);
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const okStatus = status === "completed" || status === "paid" || status === "success";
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
