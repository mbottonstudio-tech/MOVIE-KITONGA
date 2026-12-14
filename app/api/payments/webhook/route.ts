import { NextResponse } from "next/server";
import crypto from "crypto";

type OrderRecord = {
  orderId: string;
  postId: string;
  expectedAmountTzs: number;
  amountPaidTzs: number;
  status: string;
  unlocked: boolean;
};

const ordersById = new Map<string, OrderRecord>();

function verifySignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string | undefined
): boolean {
  if (!secret) return true;
  if (!signatureHeader) return false;

  const cleanSig = signatureHeader.replace(/^sha256=/i, "").trim();
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  try {
    return crypto.timingSafeEqual(
      Buffer.from(cleanSig),
      Buffer.from(expected)
    );
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature =
      req.headers.get("x-infinitypay-signature") ||
      req.headers.get("x-signature") ||
      req.headers.get("signature");

    const webhookSecret = process.env.INFINITYPAY_WEBHOOK_SECRET;
    if (!verifySignature(rawBody, signature, webhookSecret)) {
      return NextResponse.json(
        { ok: false, error: "Invalid signature" },
        { status: 401 }
      );
    }

    const body = rawBody ? JSON.parse(rawBody) : {};
    const data = (body.data || body) as Record<string, unknown>;

    const orderId = String(
      data.orderId ||
        data.order_id ||
        data.reference ||
        body.orderId ||
        body.order_id ||
        body.reference ||
        ""
    ).trim();

    const postId = String(
      data.postId ||
        data.post_id ||
        data.slug ||
        body.postId ||
        body.post_id ||
        ""
    ).trim();

    const amountPaidTzs = Number(
      data.amountPaidTzs ??
        data.amount_paid ??
        data.amount ??
        body.amount ??
        0
    );

    const existing = orderId ? ordersById.get(orderId) : undefined;
    const expectedAmountTzs = Number(
      data.expectedAmountTzs ??
        data.expected_amount ??
        existing?.expectedAmountTzs ??
        amountPaidTzs
    );

    const status = String(data.status || body.event || "paid").toLowerCase();
    const isPaid =
      status.includes("paid") ||
      status.includes("success") ||
      status.includes("completed");

    const unlocked =
      Boolean(isPaid) &&
      amountPaidTzs > 0 &&
      amountPaidTzs >= expectedAmountTzs;

    if (orderId) {
      ordersById.set(orderId, {
        orderId,
        postId: postId || existing?.postId || "",
        expectedAmountTzs,
        amountPaidTzs,
        status: unlocked ? "paid" : status,
        unlocked,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        received: true,
        orderId: orderId || null,
        postId: postId || existing?.postId || null,
        expectedAmountTzs,
        amountPaidTzs,
        unlocked,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Webhook error:", err);
    return NextResponse.json(
      { ok: false, error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json(
    { ok: true, endpoint: "/api/payments/webhook" },
    { status: 200 }
  );
}
