import { NextResponse } from "next/server";

// Badilisha hii itumie hifadhi/database yako ya pamoja ya oda na video zilizofunguliwa
const unlockedOrders = new Map<
  string,
  {
    orderId: string;
    videoId: string;
    customerRef?: string;
    unlocked: boolean;
    videoUrl: string;
  }
>();

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const orderId = String(searchParams.get("orderId") || "").trim();
  const customerRef = String(searchParams.get("customerRef") || "").trim();

  if (!orderId) {
    return NextResponse.json(
      { unlocked: false, videoUrl: null, reason: "orderId inahitajika" },
      { status: 400 }
    );
  }

  const record = unlockedOrders.get(orderId);
  if (!record || !record.unlocked) {
    return NextResponse.json({
      unlocked: false,
      videoUrl: null,
    });
  }

  if (record.customerRef && customerRef && record.customerRef !== customerRef) {
    return NextResponse.json(
      { unlocked: false, videoUrl: null, reason: "customerRef hailingani" },
      { status: 403 }
    );
  }

  return NextResponse.json({
    unlocked: true,
    videoUrl: record.videoUrl,
    videoId: record.videoId,
  });
}
