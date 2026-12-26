import { NextRequest, NextResponse } from "next/server";
import { getPalmPesaConfig, getVideoPricing, saveOrder } from "@/lib/palmpesa";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const videoId = String(body.videoId || "").trim();
  const phone = String(body.phone || "").trim();
  const userId = String(body.userId || "guest").trim();

  if (!videoId || !phone) {
    return NextResponse.json({ error: "videoId na phone zinahitajika" }, { status: 400 });
  }

  const video = await getVideoPricing(videoId);
  if (!video) {
    return NextResponse.json({ error: "Video haijawekwa kwenye mfumo" }, { status: 404 });
  }

  if (!video.isVip || video.priceTzs <= 0) {
    return NextResponse.json({ unlocked: true, priceTzs: 0 });
  }

  const cfg = await getPalmPesaConfig();
  if (!cfg.apiKey) {
    return NextResponse.json({ error: "API ya Palm Pesa haijapangwa" }, { status: 500 });
  }

  const transactionId = `MK-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const lockedAmount = Number(video.priceTzs);

  await saveOrder({
    transactionId,
    videoId: video.id,
    userId,
    phone,
    expectedAmount: lockedAmount,
    status: "pending",
    createdAt: Date.now(),
  });

  const res = await fetch(`${cfg.baseUrl}/api/pay`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.apiKey}`,
      "X-User-Ref": cfg.userRef,
    },
    body: JSON.stringify({
      transaction_id: transactionId,
      amount: lockedAmount,
      phone,
    }),
  });

  const providerData = await res.json().catch(() => ({}));
  if (!res.ok) {
    return NextResponse.json({ error: "Imeshindwa kuanza malipo", providerData }, { status: 502 });
  }

  return NextResponse.json({ ok: true, transactionId, amount: lockedAmount });
}
