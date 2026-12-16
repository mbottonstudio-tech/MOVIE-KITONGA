import { NextResponse } from "next/server";

type PushSubscriptionRecord = {
  endpoint: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
};

// Hifadhi ya muda ya kumbukumbu za wateja waliowasha push
const subscribers = new Map<string, PushSubscriptionRecord>();

export async function POST(req: Request) {
  try {
    const payload = await req.json();

    // 1. Kama ni mtazamaji anajiunga na push notifications
    if (payload?.subscription?.endpoint) {
      const sub: PushSubscriptionRecord = payload.subscription;
      subscribers.set(sub.endpoint, sub);

      return NextResponse.json({
        ok: true,
        message: "Subscribed to push notifications",
        totalSubscribers: subscribers.size,
      });
    }

    // 2. Kama ni tukio la post mpya linatumwa kwa muda husika
    const title = String(payload?.title || "MOVIE KITONGA — Post Mpya");
    const body = String(
      payload?.body || "Maudhui mapya yamechapishwa sasa hivi. Gusa kuangalia!"
    );
    const url = String(payload?.url || "/");

    return NextResponse.json({
      ok: true,
      dispatchedAt: new Date().toISOString(),
      recipientsCount: subscribers.size,
      notification: { title, body, url },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload" },
      { status: 400 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    totalSubscribers: subscribers.size,
  });
}
