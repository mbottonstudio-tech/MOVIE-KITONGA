import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const payload = await req.json().catch(() => ({}));
    const eventName = String(
      payload?.event || payload?.type || ""
    ).toLowerCase();
    const status = String(
      payload?.data?.status || payload?.status || ""
    ).toLowerCase();

    const isPaid =
      eventName === "collection.success" ||
      eventName === "payment_link.paid" ||
      status === "successful" ||
      status === "paid";

    const reference = String(
      payload?.data?.reference ||
        payload?.data?.orderId ||
        payload?.reference ||
        payload?.orderId ||
        ""
    ).trim();

    return NextResponse.json({
      ok: true,
      received: true,
      paid: isPaid,
      reference,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Webhook payload invalid" },
      { status: 400 }
    );
  }
}
