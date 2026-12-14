import { NextRequest, NextResponse } from "next/server";

type PushRequestBody = {
  orderId?: string;
  videoId?: string;
  amount?: number;
  phone?: string;
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as PushRequestBody;
    const orderId = String(body.orderId || "").trim();
    const videoId = String(body.videoId || "").trim();
    const amount = Number(body.amount || 0);
    const cleanPhone = String(body.phone || "")
      .replace(/\s+/g, "")
      .trim();

    if (!orderId || !videoId || !Number.isFinite(amount) || amount < 100) {
      return NextResponse.json(
        { ok: false, message: "Taarifa za malipo hazijakamilika." },
        { status: 400 }
      );
    }

    if (
      !/^0[67]\d{8}$/.test(cleanPhone) &&
      !/^255[67]\d{8}$/.test(cleanPhone)
    ) {
      return NextResponse.json(
        { ok: false, message: "Namba ya simu si sahihi." },
        { status: 400 }
      );
    }

    const normalizedPhone = cleanPhone.startsWith("0")
      ? `255${cleanPhone.slice(1)}`
      : cleanPhone;

    const pushUrl = process.env.PAYMENT_PUSH_URL;
    const apiKey = process.env.PAYMENT_API_KEY;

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
        }),
      });

      const gwData = await gwRes.json().catch(() => ({}));
      if (!gwRes.ok) {
        return NextResponse.json(
          {
            ok: false,
            message:
              gwData?.message ||
              "Imeshindwa kutuma ombi la malipo. Jaribu tena.",
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        status: gwData?.status || "PENDING",
        unlocked: Boolean(gwData?.unlocked),
        videoUrl: gwData?.videoUrl || "",
        orderId,
        phone: normalizedPhone,
      });
    }

    return NextResponse.json({
      ok: true,
      status: "PENDING",
      unlocked: false,
      orderId,
      phone: normalizedPhone,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Hitilafu ya seva wakati wa kutuma ombi." },
      { status: 500 }
    );
  }
}
