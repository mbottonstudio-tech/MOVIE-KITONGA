import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type CreateLinkBody = {
  videoId?: string | number;
  movieTitle?: string;
  orderId?: string;
  customerRef?: string;
  amount?: number | string;
  customerPhone?: string;
  customerEmail?: string;
  customerName?: string;
  fallbackPaymentLink?: string;
};

const MIN_COLLECTION_AMOUNT = 1500;

function sanitizeOrderReference(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned || `MK_${Date.now()}`;
}

function normalizeExactAmount(raw?: number | string): number {
  const numeric = Number(String(raw ?? "").replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(numeric) || numeric < MIN_COLLECTION_AMOUNT) {
    return MIN_COLLECTION_AMOUNT;
  }
  return Math.round(numeric);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as CreateLinkBody;

    const exactAmount = normalizeExactAmount(body.amount);
    const rawRef =
      body.orderId || `MK_${String(body.videoId || "VID")}_${Date.now()}`;
    const orderId = sanitizeOrderReference(rawRef);
    const customerRef =
      body.customerRef || `CUST_${String(body.videoId || "VID")}`;

    const apiKey = process.env.INFINITYPAY_API_KEY?.trim() || "";
    const createUrl =
      process.env.INFINITYPAY_CREATE_URL?.trim() ||
      "https://api.infinitypay.me/v1/collections";
    const origin = req.nextUrl.origin;

    if (apiKey) {
      const res = await fetch(createUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          orderId,
          reference: orderId,
          customerRef,
          amount: exactAmount,
          currency: "TZS",
          description: body.movieTitle
            ? `VIP Unlock: ${body.movieTitle}`
            : "Movie Kitonga VIP Video",
          customerName: body.customerName || customerRef,
          customerEmail: body.customerEmail || "info@moviekitonga.com",
          customerPhone: body.customerPhone?.trim() || undefined,
          callbackUrl: `${origin}/api/payments/webhook`,
          returnUrl: `${origin}/?paidOrder=${encodeURIComponent(orderId)}`,
        }),
        cache: "no-store",
      });

      const data = await res.json().catch(() => ({}));
      const checkoutUrl =
        data?.checkoutUrl ||
        data?.paymentUrl ||
        data?.url ||
        data?.data?.checkoutUrl ||
        data?.data?.url ||
        "";

      if (res.ok && checkoutUrl) {
        return NextResponse.json({
          ok: true,
          provider: "infinitypay",
          checkoutUrl,
          orderId,
          customerRef,
          amount: exactAmount,
        });
      }
    }

    const fallbackUrl = (body.fallbackPaymentLink || "").trim();
    if (
      fallbackUrl &&
      (fallbackUrl.startsWith("https://") || fallbackUrl.startsWith("http://"))
    ) {
      return NextResponse.json({
        ok: true,
        provider: "infinitypay-link",
        checkoutUrl: fallbackUrl,
        orderId,
        customerRef,
        amount: exactAmount,
        manualVerifyRequired: !apiKey,
      });
    }

    return NextResponse.json(
      {
        ok: false,
        error:
          "Configure INFINITYPAY_API_KEY in Cloudflare Workers secrets or set paymentLink on the movie.",
      },
      { status: 400 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "InfinityPay link error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
