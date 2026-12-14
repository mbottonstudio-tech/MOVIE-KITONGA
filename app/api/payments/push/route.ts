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
    const amount = Number(body.amount || 0);
    const cleanPhone = String(body.phone || "")
      .replace(/\s+/g, "")
      .trim();
    const paymentLink = String(body.paymentLink || "").trim();

    if (!orderId || !videoId || !Number.isFinite(amount) || amount < 100) {
      return NextResponse.json(
        { ok: false, unlocked: false, message: "Taarifa za malipo hazijakamilika." },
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

    const pushUrl = String(process.env.PAYMENT_PUSH_URL || "").trim();
    const apiKey = String(process.env.PAYMENT_API_KEY || "").trim();

    if (pushUrl) {
      const gwRes = await fetch(pushUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          orderId,
          videoId,
          amount,
          phone: normalizedPhone,
          paymentLink,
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
              "Imeshindwa kutuma ombi la malipo. Jaribu tena.",
            paymentUrl:
              gwData?.paymentUrl || gwData?.checkoutUrl || paymentLink || "",
          },
          { status: 502 }
        );
      }

      const unlocked =
        Boolean(gwData?.unlocked) ||
        ["PAID", "COMPLETED", "SUCCESS"].includes(
          String(gwData?.status || "").toUpperCase()
        );

      return NextResponse.json({
        ok: true,
        status: unlocked ? "COMPLETED" : gwData?.status || "PENDING",
        unlocked,
        videoUrl: gwData?.videoUrl || "",
        paymentUrl:
          gwData?.paymentUrl ||
          gwData?.checkoutUrl ||
          gwData?.url ||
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
      paymentUrl: paymentLink,
      orderId,
      phone: normalizedPhone,
    });
  } catch {
    return NextResponse.json(
      { ok: false, unlocked: false, message: "Hitilafu ya seva wakati wa kutuma ombi." },
      { status: 500 }
    );
  }
}
