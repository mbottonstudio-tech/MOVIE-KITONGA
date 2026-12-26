import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const POSTS_KV_KEY = "movie_kitonga_posts_v1.json";
const DEFAULT_CALLBACK_URL = "https://moviekitonga.com/api/payments/webhook";

type PlanType = "MOVIE" | "DAY" | "WEEK" | "MONTH";

const PASS_PLANS: Record<
  Exclude<PlanType, "MOVIE">,
  { days: number; amount: number }
> = {
  DAY: { days: 1, amount: 1500 },
  WEEK: { days: 7, amount: 5000 },
  MONTH: { days: 30, amount: 15000 },
};

type KVLike = {
  get: <T = unknown>(
    key: string,
    type?: "text" | "json" | "arrayBuffer" | "stream"
  ) => Promise<T | null>;
  put: (
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ) => Promise<void>;
};

type PostLike = {
  id?: string | number;
  price?: string | number;
  episodes?: Array<{
    id?: string | number;
    price?: string | number;
  }>;
};

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return `255${digits.slice(1)}`;
  }
  return digits;
}

function parsePriceTzs(raw: unknown): number {
  const digits = String(raw ?? "").replace(/[^\d]/g, "");
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function normalizePlanType(raw: unknown): PlanType {
  const val = String(raw || "MOVIE").trim().toUpperCase();
  if (val === "DAY" || val === "DAILY") return "DAY";
  if (val === "WEEK" || val === "WEEKLY") return "WEEK";
  if (val === "MONTH" || val === "MONTHLY") return "MONTH";
  return "MOVIE";
}

function makeTransactionId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `mk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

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

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  if (body?.testOnly) {
    return NextResponse.json({ ok: true, mode: "testOnly" });
  }

  const phone = normalizePhone(String(body?.phone || ""));
  const postId = String(body?.postId || "").trim();
  const episodeId = String(body?.episodeId || "").trim();
  const planType = normalizePlanType(body?.planType);

  if (!phone || !postId) {
    return NextResponse.json(
      { ok: false, error: "phone and postId required" },
      { status: 400 }
    );
  }

  const env = await getEnv();
  const kv = env.MOVIE_KITONGA_KV as KVLike | undefined;
  const apiKey = String(env.PALMPESA_API_KEY || "").trim();
  const userRef = String(env.PALMPESA_USER_REF || "USR-66CF30673886").trim();
  const webhookSecret = String(env.PAYMENT_WEBHOOK_SECRET || "").trim();
  const callbackUrl = String(
    env.PAYMENT_CALLBACK_URL || DEFAULT_CALLBACK_URL
  ).trim();

  if (!kv || !apiKey) {
    return NextResponse.json(
      { ok: false, error: "MOVIE_KITONGA_KV or PALMPESA_API_KEY missing" },
      { status: 500 }
    );
  }

  let amount = 0;
  let planDays = 0;

  if (planType !== "MOVIE") {
    const planConfig = PASS_PLANS[planType];
    amount = planConfig.amount;
    planDays = planConfig.days;
  } else {
    const savedPosts = (await kv.get<PostLike[]>(POSTS_KV_KEY, "json")) || [];
    const post = savedPosts.find(
      (p) => String(p.id ?? "").toLowerCase() === postId.toLowerCase()
    );

    const episode = episodeId
      ? post?.episodes?.find(
          (ep) => String(ep.id ?? "").toLowerCase() === episodeId.toLowerCase()
        )
      : undefined;

    amount =
      parsePriceTzs(episode?.price) ||
      parsePriceTzs(post?.price) ||
      parsePriceTzs(body?.amount);
  }

  if (amount <= 0) {
    return NextResponse.json(
      { ok: false, error: "Invalid VIP price" },
      { status: 400 }
    );
  }

  const transactionId = makeTransactionId();

  const res = await fetch("https://palmpesa.co.tz/api/v2/async/payments", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...(webhookSecret ? { "x-webhook-secret": webhookSecret } : {}),
    },
    body: JSON.stringify({
      user_ref: userRef,
      transaction_id: transactionId,
      amount,
      currency: "TZS",
      payer_phone: phone,
      callback_url: callbackUrl,
      metadata: { postId, episodeId, planType, planDays, userRef },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    return NextResponse.json(
      { ok: false, error: "PalmPesa error", details: data },
      { status: 502 }
    );
  }

  const orderId = String(data?.order_id || data?.orderId || transactionId);
  const checkoutUrl =
    typeof data?.checkout_url === "string"
      ? data.checkout_url
      : typeof data?.payment_url === "string"
      ? data.payment_url
      : typeof data?.url === "string"
      ? data.url
      : undefined;

  await kv.put(
    `MK_ORDER:${orderId}`,
    JSON.stringify({
      orderId,
      transactionId,
      postId,
      episodeId: episodeId || undefined,
      planType,
      planDays,
      amount,
      currency: "TZS",
      phone,
      status: "PENDING",
      createdAt: Date.now(),
    }),
    { expirationTtl: 60 * 60 * 24 }
  );

  return NextResponse.json({
    ok: true,
    orderId,
    transactionId,
    planType,
    planDays,
    amount,
    currency: "TZS",
    checkoutUrl,
  });
}
