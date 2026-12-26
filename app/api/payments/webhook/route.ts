import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type KVNamespaceLike = {
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
};

type WebhookPayload = {
  orderId?: string;
  order_id?: string;
  status?: string;
  amount?: number | string;
  movieId?: string;
  movieIds?: string[];
};

const PAID_TTL_SECONDS = 60 * 60 * 24 * 30;

function getKV(): KVNamespaceLike | null {
  try {
    const ctx = getCloudflareContext();
    const env = ctx?.env as Record<string, unknown> | undefined;
    return (env?.MK_KV as KVNamespaceLike | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const secret = req.headers.get("x-webhook-secret") || "";
  const ctx = getCloudflareContext();
  const env = ctx?.env as Record<string, string | undefined> | undefined;
  const expectedSecret = env?.PAYMENT_WEBHOOK_SECRET || "";

  if (expectedSecret && secret !== expectedSecret) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const kv = getKV();
  if (!kv) {
    return NextResponse.json(
      { ok: false, error: "MK_KV binding missing" },
      { status: 500 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as WebhookPayload;
  const orderId = String(body.orderId || body.order_id || "").trim();
  const status = String(body.status || "PAID").toUpperCase();

  if (!orderId) {
    return NextResponse.json({ ok: false, error: "orderId required" }, { status: 400 });
  }

  if (status !== "PAID" && status !== "COMPLETED" && status !== "SUCCESS") {
    return NextResponse.json({ ok: true, ignored: true, status });
  }

  const record = {
    orderId,
    status: "PAID",
    amount: Number(body.amount || 0),
    movieId: body.movieId ? String(body.movieId) : undefined,
    movieIds: Array.isArray(body.movieIds) ? body.movieIds.map(String) : undefined,
    paidAt: Date.now(),
  };

  await kv.put(`MK_PAID:${orderId}`, JSON.stringify(record), {
    expirationTtl: PAID_TTL_SECONDS,
  });

  return NextResponse.json({ ok: true, orderId, status: "PAID" });
}
