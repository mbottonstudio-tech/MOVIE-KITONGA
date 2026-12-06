import { NextRequest, NextResponse } from "next/server";

type CreateLinkBody = {
  videoId?: string | number;
  movieTitle?: string;
  orderId?: string;
  customerRef?: string;
  amount?: number | string;
  customerPhone?: string;
  customerEmail?: string;
  customerName?: string;
};

const MIN_COLLECTION_AMOUNT = 1500;

function sanitizeOrderReference(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, "");
  return cleaned || `MK${Date.now()}`;
}

function normalizeExactAmount(raw?: number | string): number {
  const numeric = Number(String(raw ?? "").replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(numeric) || numeric < MIN_COLLECTION_AMOUNT) {
    return MIN_COLLECTION_AMOUNT;
  }
  return Math.round(numeric);
}

async function getClickPesaToken(): Promise<string> {
  const clientId = process.env.CLICKPESA_CLIENT_ID || "";
  const apiKey = process.env.CLICKPESA_API_KEY || "";

  if (!clientId || !apiKey) {
    throw new Error("Missing CLICKPESA_CLIENT_ID or CLICKPESA_API_KEY");
  }

  const res = await fetch(
    "https://api.clickpesa.com/third-parties/generate-token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "client-id": clientId,
        "api-key": apiKey,
      },
    }
  );

  const data = await res.json().catch(() => ({}));
  const token =
    data?.token || data?.access_token || data?.data?.token || "";

  if (!res.ok || !token) {
    throw new Error("Failed to generate ClickPesa authorization token");
  }

  return String(token).replace(/^Bearer\s+/i, "").trim();
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as CreateLinkBody;

    // Hakikisha bei unayopitisha hapa inatoka kwenye data ya video iliyohifadhiwa (si bei ya kiholela ya mteja)
    const exactAmount = normalizeExactAmount(body.amount);
    const rawRef =
      body.orderId ||
      `MK${String(body.videoId || "VID")}${Date.now()}`;
    const orderReference = sanitizeOrderReference(rawRef);

    const token = await getClickPesaToken();
    const origin = req.nextUrl.origin;

    const payload: Record<string, unknown> = {
      totalPrice: String(exactAmount),
      orderReference,
      customerName: body.customerName || body.customerRef || "Movie Kitonga User",
      customerEmail: body.customerEmail || "mbottonstudio@gmail.com",
      description: body.movieTitle
        ? `VIP Unlock: ${body.movieTitle}`
        : "Movie Kitonga VIP Video",
      callbackUrl: `${origin}/api/payments/webhook`,
    };

    if (body.customerPhone && body.customerPhone.trim()) {
      payload.customerPhone = body.customerPhone.trim();
    }

    const clickpesaRes = await fetch(
      "https://api.clickpesa.com/third-parties/checkout-link/generate-checkout-url",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      }
    );

    const clickpesaData = await clickpesaRes.json().catch(() => ({}));
    const checkoutUrl =
      clickpesaData?.checkoutUrl ||
      clickpesaData?.url ||
      clickpesaData?.link ||
      clickpesaData?.data?.checkoutUrl ||
      clickpesaData?.data?.url ||
      clickpesaData?.data?.link ||
      "";

    if (!clickpesaRes.ok || !checkoutUrl) {
      return NextResponse.json(
        {
          ok: false,
          error:
            clickpesaData?.message ||
            "Could not generate ClickPesa checkout link",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      checkoutUrl,
      orderId: orderReference,
      customerRef: body.customerRef || `CUST_${String(body.videoId || "VID")}`,
      amount: exactAmount,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Payment link generation error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
