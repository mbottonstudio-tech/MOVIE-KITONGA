import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderId = String(body?.orderId || `MK_${Date.now()}`);
    const amount = Math.max(0, Number(body?.amount || 0));
    const fallbackPaymentLink = String(body?.fallbackPaymentLink || "").trim();

    if (amount <= 0) {
      return NextResponse.json(
        { error: "Invalid amount" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      orderId,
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
