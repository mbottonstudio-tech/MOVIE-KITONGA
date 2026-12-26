import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

type KVLike = {
  get(key: string): Promise<string | null>;
};

async function getEnv(): Promise<Record<string, unknown>> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    if (ctx?.env && typeof ctx.env === "object") {
      return ctx.env as Record<string, unknown>;
    }
  } catch {
    try {
      const ctx = getCloudflareContext();
      if (ctx?.env && typeof ctx.env === "object") {
        return ctx.env as Record<string, unknown>;
      }
    } catch {}
  }
  return {};
}

export async function GET(req: NextRequest) {
  const orderId = (req.nextUrl.searchParams.get("orderId") || "").trim();
  if (!orderId) {
    return NextResponse.json(
      { ok: false, error: "orderId required" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const env = await getEnv();
  const kv = env.MOVIE_KITONGA_KV as KVLike | undefined;
  if (!kv) {
    return NextResponse.json(
      { ok: false, error: "MOVIE_KITONGA_KV binding missing" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const paidRaw = await kv.get(`MK_PAID:${orderId}`);
  if (paidRaw) {
    const payment = JSON.parse(paidRaw) as Record<string, unknown>;
    return NextResponse.json(
      { ok: true, paid: true, status: "PAID", payment },
      { headers: NO_STORE_HEADERS }
    );
  }

  const orderRaw = await kv.get(`MK_ORDER:${orderId}`);
  const order = orderRaw
    ? (JSON.parse(orderRaw) as Record<string, unknown>)
    : null;
  const isPaid =
    String(order?.status || "").toLowerCase() === "paid" ||
    String(order?.status || "").toLowerCase() === "completed";

  return NextResponse.json(
    {
      ok: true,
      paid: isPaid,
      status: isPaid ? "PAID" : String(order?.status || "PENDING"),
      order,
    },
    { headers: NO_STORE_HEADERS }
  );
}
