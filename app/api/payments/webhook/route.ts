import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

type KVNamespaceLike = {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ): Promise<void>;
};

type OrderRecord = {
  orderId?: string;
  transactionId?: string;
  postId?: string;
  movieId?: string;
  movieIds?: string[];
  episodeId?: string;
  planType?: "MOVIE" | "DAY" | "WEEK" | "MONTH";
  planDays?: number;
  amount: number;
  currency?: string;
  phone?: string;
  status?: string;
  videoUrl?: string;
};

type WebhookPayload = {
  event_id?: string;
  orderId?: string;
  order_id?: string;
  reference?: string;
  transaction_id?: string;
  status?: string;
  amount?: number | string;
  phone?: string;
  payer_phone?: string;
  movieId?: string;
  movieIds?: string[];
  data?: {
    order_id?: string;
    transaction_id?: string;
    status?: string;
    amount?: number | string;
    phone?: string;
    payer_phone?: string;
  };
};

const PAID_TTL_SECONDS = 60 * 60 * 24 * 30;
const EVENT_TTL_SECONDS = 60 * 60 * 24 * 7;
const DEFAULT_STATUS_BASE = "https://palmpesa.co.tz/api/v2/async/payments";

const PLAN_DAYS_MAP: Record<string, number> = {
  DAY: 1,
  DAILY: 1,
  WEEK: 7,
  WEEKLY: 7,
  MONTH: 30,
  MONTHLY: 30,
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

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return `255${digits.slice(1)}`;
  }
  return digits;
}

function parseAmount(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  const cleaned = String(raw ?? "").replace(/[^0-9.]/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function extractSecret(req: NextRequest): string {
  const urlSecret = String(req.nextUrl.searchParams.get("secret") || "").trim();
  if (urlSecret) return urlSecret;

  const headerSecret = String(
    req.headers.get("x-webhook-secret") ||
      req.headers.get("x-callback-secret") ||
      ""
  ).trim();
  if (headerSecret) return headerSecret;

  const auth = String(req.headers.get("authorization") || "").trim();
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return "";
}

async function verifyWithPalmPesa(
  lookupId: string,
  apiKey: string,
  statusBase: string
): Promise<{ verified: boolean; status?: string }> {
  if (!apiKey || !lookupId) return { verified: false };
  try {
    const res = await fetch(
      `${statusBase.replace(/\/+$/, "")}/${encodeURIComponent(lookupId)}`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
      }
    );
    if (!res.ok) return { verified: false };
    const json = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const nested =
      json?.data && typeof json.data === "object"
        ? (json.data as Record<string, unknown>)
        : json;
    const remoteStatus = String(
      nested?.status || json?.status || ""
    ).toUpperCase();
    return {
      verified:
        remoteStatus === "PAID" ||
        remoteStatus === "COMPLETED" ||
        remoteStatus === "SUCCESS",
      status: remoteStatus,
    };
  } catch {
    return { verified: false };
  }
}

function isPaidStatus(status: string): boolean {
  return status === "PAID" || status === "COMPLETED" || status === "SUCCESS";
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    route: "/api/payments/webhook",
    methods: ["POST"],
  });
}

export async function POST(req: NextRequest) {
  const env = await getEnv();
  const kv =
    (env.MOVIE_KITONGA_KV as KVNamespaceLike | undefined) ||
    (env.MK_KV as KVNamespaceLike | undefined) ||
    null;

  if (!kv) {
    console.error("[webhook] MOVIE_KITONGA_KV binding missing");
    return NextResponse.json(
      { ok: false, error: "MOVIE_KITONGA_KV binding missing" },
      { status: 500 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as WebhookPayload;
  const nested = body.data || {};

  const orderId = String(
    body.orderId ||
      body.order_id ||
      nested.order_id ||
      body.reference ||
      body.transaction_id ||
      nested.transaction_id ||
      ""
  ).trim();

  const txId = String(
    body.transaction_id || nested.transaction_id || ""
  ).trim();

  const rawStatus = String(body.status || nested.status || "").toUpperCase();
  const eventId = String(body.event_id || txId || orderId || "").trim();

  if (!orderId) {
    return NextResponse.json(
      { ok: false, error: "orderId required" },
      { status: 400 }
    );
  }

  const expectedSecret = String(env.PAYMENT_WEBHOOK_SECRET || "").trim();
  const secret = extractSecret(req);
  const secretMatches = Boolean(expectedSecret && secret === expectedSecret);

  // Ikiwa secret imetumwa lakini si sahihi, kataa
  if (secret && expectedSecret && !secretMatches) {
    console.warn("[webhook] Invalid webhook secret", { orderId });
    return NextResponse.json(
      { ok: false, error: "Invalid webhook secret" },
      { status: 401 }
    );
  }

  const existingOrderRaw =
    (await kv.get(`MK_ORDER:${orderId}`)) ||
    (txId ? await kv.get(`MK_ORDER:${txId}`) : null);

  let existingOrder: OrderRecord | null = null;
  if (existingOrderRaw) {
    try {
      existingOrder = JSON.parse(existingOrderRaw) as OrderRecord;
    } catch {
      existingOrder = null;
    }
  }

  const apiKey = String(env.PALMPESA_API_KEY || "").trim();
  const statusBase = String(
    env.PALMPESA_STATUS_ENDPOINT || DEFAULT_STATUS_BASE
  ).trim();

  let remoteCheck = { verified: false, status: "" };
  if (!secretMatches && !isPaidStatus(rawStatus)) {
    const lookupId = existingOrder?.transactionId || txId || orderId;
    remoteCheck = await verifyWithPalmPesa(lookupId, apiKey, statusBase);
  }

  const effectiveStatus = remoteCheck.verified ? "PAID" : rawStatus;

  if (!isPaidStatus(effectiveStatus)) {
    return NextResponse.json({
      ok: true,
      ignored: true,
      orderId,
      status: effectiveStatus || "PENDING",
    });
  }

  if (eventId) {
    const evtKey = `MK_EVT:${eventId}:${effectiveStatus}`;
    const seen = await kv.get(evtKey);
    if (seen) {
      return NextResponse.json({ ok: true, duplicate: true, orderId });
    }
    await kv.put(evtKey, "1", { expirationTtl: EVENT_TTL_SECONDS });
  }

  const incomingAmount = parseAmount(
    body.amount ?? nested.amount ?? existingOrder?.amount ?? 0
  );
  if (
    existingOrder &&
    existingOrder.amount > 0 &&
    incomingAmount > 0 &&
    Math.abs(incomingAmount - existingOrder.amount) > 1
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: "Amount mismatch",
        expected: existingOrder.amount,
        received: incomingAmount,
      },
      { status: 409 }
    );
  }

  const now = Date.now();
  const phone = normalizePhone(
    String(
      body.phone ||
        body.payer_phone ||
        nested.phone ||
        nested.payer_phone ||
        existingOrder?.phone ||
        ""
    )
  );
  const planKey = String(existingOrder?.planType || "MOVIE").toUpperCase();
  const planDays =
    Number(existingOrder?.planDays || 0) || PLAN_DAYS_MAP[planKey] || 0;

  const movieId = body.movieId
    ? String(body.movieId)
    : existingOrder?.movieId || existingOrder?.postId;

  const canonicalOrderId = existingOrder?.orderId || orderId;

  const record = {
    orderId: canonicalOrderId,
    transactionId: txId || existingOrder?.transactionId || undefined,
    status: "PAID",
    amount: incomingAmount || existingOrder?.amount || 0,
    phone: phone || undefined,
    movieId,
    movieIds: Array.isArray(body.movieIds)
      ? body.movieIds.map(String)
      : existingOrder?.movieIds,
    videoUrl: existingOrder?.videoUrl,
    planType: planKey,
    paidAt: now,
  };

  // Hifadhi MK_PAID chini ya keys zote zinazoweza kuulizwa na /api/payments/status
  const paidKeys = Array.from(
    new Set(
      [orderId, canonicalOrderId, txId, existingOrder?.transactionId]
        .filter((k): k is string => Boolean(k && k.trim()))
        .map((k) => `MK_PAID:${k.trim()}`)
    )
  );

  await Promise.all(
    paidKeys.map((key) =>
      kv.put(key, JSON.stringify(record), { expirationTtl: PAID_TTL_SECONDS })
    )
  );

  if (existingOrder) {
    const orderKeys = Array.from(
      new Set(
        [canonicalOrderId, orderId, txId, existingOrder.transactionId]
          .filter((k): k is string => Boolean(k && k.trim()))
          .map((k) => `MK_ORDER:${k.trim()}`)
      )
    );
    await Promise.all(
      orderKeys.map((key) =>
        kv.put(
          key,
          JSON.stringify({ ...existingOrder, status: "PAID", paidAt: now }),
          { expirationTtl: PAID_TTL_SECONDS }
        )
      )
    );
  }

  if (phone && planDays > 0) {
    const ttlSeconds = planDays * 24 * 60 * 60;
    const expiresAt = now + ttlSeconds * 1000;
    await kv.put(
      `MK_PASS:${phone}`,
      JSON.stringify({
        phone,
        planType: planKey,
        planDays,
        orderId: canonicalOrderId,
        activatedAt: now,
        expiresAt,
      }),
      { expirationTtl: ttlSeconds }
    );
  }

  return NextResponse.json({
    ok: true,
    orderId: canonicalOrderId,
    status: "PAID",
  });
}
