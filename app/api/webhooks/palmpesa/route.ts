import { NextRequest, NextResponse } from "next/server";
import { getOrder, grantVipAccess, markOrderPaid } from "@/lib/palmpesa";

export async function POST(req: NextRequest) {
  const payload = await req.json().catch(() => null);
  if (!payload) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

  const transactionId = String(payload.transaction_id || payload.reference || "").trim();
  const status = String(payload.status || "").toLowerCase();
  const paidAmount = Number(payload.amount ?? payload.paid_amount ?? 0);

  if (!transactionId) return NextResponse.json({ error: "Missing transaction_id" }, { status: 400 });

  const order = await getOrder(transactionId);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  const okStatus = status === "completed" || status === "paid" || status === "success";
  if (!okStatus) return NextResponse.json({ received: true, status });

  if (paidAmount < order.expectedAmount) {
    return NextResponse.json({ error: "Amount mismatch" }, { status: 400 });
  }

  if (order.status !== "paid") {
    await markOrderPaid(transactionId);
    await grantVipAccess(order.userId, order.videoId);
  }

  return NextResponse.json({ ok: true, unlocked: true });
}
