import { NextRequest, NextResponse } from "next/server";
import { getPalmPesaConfig, getVideoPricing, saveOrder } from "@/lib/palmpesa";

function normalizeTzPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return `255${digits.slice(1)}`;
  }
  return digits;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const videoId = String(body.videoId || "").trim();
  const phone = normalizeTzPhone(String(body.phone || "").trim());
  const userId = String(body.userId || "guest").trim();

  if (!videoId || phone.length < 9) {
    return NextResponse.json({ error: "videoId na phone sahihi zinahitajika" }, { status: 400 });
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
  if (!Number.isFinite(lockedAmount) || lockedAmount <= 0) {
    return NextResponse.json({ error: "Bei ya video si sahihi" }, { status: 400 });
  }

  await saveOrder({
    transactionId,
    videoId: video.id,
    userId,
    phone,
    expectedAmount: lockedAmount,
    status: "pending",
    createdAt: Date.now(),
  });

  const baseUrl = cfg.baseUrl.replace(/\/+$/, "");
  const res = await fetch(`${baseUrl}/api/pay`, {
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
    signal: AbortSignal.timeout(15_000),
  });

  const providerData = await res.json().catch(() => ({}));
  if (!res.ok) {
    return NextResponse.json({ error: "Imeshindwa kuanza malipo", providerData }, { status: 502 });
  }

  return NextResponse.json({ ok: true, transactionId, amount: lockedAmount });
}
