import { NextRequest, NextResponse } from "next/server";

type PushBody = {
  orderId?: string;
  videoId?: string;
  amount?: number;
  phone?: string;
  paymentLink?: string;
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as PushBody;
    const orderId = String(body.orderId || "").trim();
    const videoId = String(body.videoId || "").trim();
    const exactAmount = Math.round(Number(body.amount || 0));
    const cleanPhone = String(body.phone || "")
      .replace(/\s+/g, "")
      .trim();
    const paymentLink = String(body.paymentLink || "").trim();

    if (!orderId || !videoId || !Number.isFinite(exactAmount) || exactAmount < 100) {
      return NextResponse.json(
        {
          ok: false,
          unlocked: false,
          message: "Bei ya chapisho haijakamilika (lazima iwe kuanzia 100 TZS).",
        },
        { status: 400 }
      );
    }

    if (
      !/^0[67]\d{8}$/.test(cleanPhone) &&
      !/^255[67]\d{8}$/.test(cleanPhone)
    ) {
      return NextResponse.json(
        { ok: false, unlocked: false, message: "Namba ya simu si sahihi." },
        { status: 400 }
      );
    }

    const normalizedPhone = cleanPhone.startsWith("0")
      ? `255${cleanPhone.slice(1)}`
      : cleanPhone;

    const secretKey = String(process.env.INFINITYPAY_SECRET_KEY || "").trim();
    const pushEndpoint = String(
      process.env.INFINITYPAY_PUSH_URL ||
        "https://api.infinitypay.me/v1/collections"
    ).trim();

    if (secretKey) {
      const gwRes = await fetch(pushEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${secretKey}`,
          "Idempotency-Key": orderId,
        },
        body: JSON.stringify({
          reference: orderId,
          amount: exactAmount,
          currency: "TZS",
          phone: normalizedPhone,
          metadata: { videoId, amount: exactAmount },
        }),
      });

      const gwData = await gwRes.json().catch(() => ({}));
      if (!gwRes.ok) {
        return NextResponse.json(
          {
            ok: false,
            unlocked: false,
            message:
              gwData?.message ||
              gwData?.error?.message ||
              "Imeshindwa kuanzisha malipo kwenye InfinityPay.",
            paymentUrl:
              gwData?.payment_url ||
              gwData?.checkout_url ||
              paymentLink ||
              "",
          },
          { status: 502 }
        );
      }

      const rawStatus = String(
        gwData?.data?.status || gwData?.status || ""
      ).toLowerCase();
      const paidAmount = Number(
        gwData?.data?.amount ?? gwData?.amount ?? exactAmount
      );
      const isAmountMatched =
        Number.isFinite(paidAmount) && Math.round(paidAmount) >= exactAmount;
      const confirmedPaid =
        (rawStatus === "successful" || rawStatus === "paid") && isAmountMatched;

      return NextResponse.json({
        ok: true,
        status: confirmedPaid ? "COMPLETED" : "PENDING",
        unlocked: confirmedPaid,
        amount: exactAmount,
        collectionId: gwData?.data?.id || gwData?.id || "",
        paymentUrl:
          gwData?.data?.payment_url ||
          gwData?.payment_url ||
          gwData?.checkout_url ||
          paymentLink ||
          "",
        orderId,
        phone: normalizedPhone,
      });
    }

    return NextResponse.json({
      ok: true,
      status: "PENDING",
      unlocked: false,
      amount: exactAmount,
      paymentUrl: paymentLink,
      orderId,
      phone: normalizedPhone,
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        unlocked: false,
        message: "Hitilafu ya seva wakati wa kutuma ombi la malipo.",
      },
      { status: 500 }
    );
  }
}
