import { NextResponse } from "next/server";

const MIN_PRICE_TZS = 100; // Kiwango cha chini cha mfumo ni 100 TZS (wewe unachagua bei mfano 500, 600+)

// Hifadhi ya mfano ya machapisho na oda (kwenye uzalishaji tumia database au hifadhi ya kudumu)
const postsById = new Map<
  string,
  { id: string; tier: "free" | "vip"; priceTzs: number; videoUrl: string }
>([
  [
    "dancer-1991",
    {
      id: "dancer-1991",
      tier: "vip",
      priceTzs: 600, // Bei unayochagua wewe mwenyewe (mfano 500, 600, 1000+)
      videoUrl: "https://cdn.example.com/private/dancer-1991.mp4",
    },
  ],
]);

const ordersById = new Map<
  string,
  {
    orderId: string;
    postId: string;
    expectedAmountTzs: number;
    amountPaidTzs: number;
    status: string;
    unlocked: boolean;
  }
>();

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const orderId = String(body.orderId || body.reference || body.order_id || "");
    const status = String(body.status || body.paymentStatus || "").toUpperCase();
    const amountPaid = Number(body.amountPaid ?? body.amount ?? body.totalAmount);

    const order = ordersById.get(orderId);
    const post = order ? postsById.get(order.postId) : undefined;

    if (!order || !post) {
      return NextResponse.json(
        { ok: false, unlocked: false, reason: "Order au chapisho halijapatikana" },
        { status: 404 }
      );
    }

    const expectedAmount = Number(post.priceTzs);
    if (!Number.isFinite(expectedAmount) || expectedAmount < MIN_PRICE_TZS) {
      return NextResponse.json(
        { ok: false, unlocked: false, reason: "Bei ya video haiko sahihi" },
        { status: 400 }
      );
    }

    const isCompleted = ["COMPLETED", "PAID", "SUCCESS"].includes(status);
    // Lazima iwe kiasi hicho hicho kamili: kisizidi wala kisipungue
    const isExactAmount =
      Number.isFinite(amountPaid) && amountPaid === expectedAmount;

    if (isCompleted && isExactAmount) {
      order.amountPaidTzs = amountPaid;
      order.status = "paid_exact";
      order.unlocked = true;
      ordersById.set(orderId, order);

      return NextResponse.json({
        ok: true,
        unlocked: true,
        orderId: order.orderId,
        postId: post.id,
        amountPaidTzs: amountPaid,
      });
    }

    order.amountPaidTzs = Number.isFinite(amountPaid) ? amountPaid : 0;
    order.status = "rejected";
    order.unlocked = false;
    ordersById.set(orderId, order);

    return NextResponse.json(
      {
        ok: false,
        unlocked: false,
        expectedAmountTzs: expectedAmount,
        amountPaidTzs: order.amountPaidTzs,
        reason: `Lipia ${expectedAmount} TZS kamili (kisizidi wala kisipungue).`,
      },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, unlocked: false, reason: "Taarifa ya webhook si sahihi" },
      { status: 400 }
    );
  }
}
