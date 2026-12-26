import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const POSTS_KV_KEY = "movie_kitonga_posts_v1.json";
const DEFAULT_CALLBACK_URL = "https://moviekitonga.com/api/payments/webhook";
const DEFAULT_PALMPESA_ENDPOINT =
  "https://palmpesa.co.tz/api/v2/async/payments";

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

function pickString(
  obj: Record<string, unknown> | undefined,
  keys: string[]
): string | undefined {
  if (!obj) return undefined;
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  }
  return undefined;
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
  const endpoint = String(
    env.PALMPESA_ENDPOINT || DEFAULT_PALMPESA_ENDPOINT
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
  const customerName = String(
    body?.name || body?.customerName || "Movie Kitonga User"
  ).trim();
  const customerEmail = String(
    body?.email || `${phone}@moviekitonga.com`
  ).trim();
  const customerAddress = String(
    body?.address || "Dar es Salaam, Tanzania"
  ).trim();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  const payload = {
    user_ref: userRef,
    transaction_id: transactionId,
    amount,
    currency: "TZS",
    name: customerName,
    email: customerEmail,
    address: customerAddress,
    payer_phone: phone,
    phone,
    callback_url: callbackUrl,
    metadata: { postId, episodeId, planType, planDays, userRef },
  };

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${apiKey}`,
        ...(webhookSecret ? { "x-webhook-secret": webhookSecret } : {}),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    return NextResponse.json(
      {
        ok: false,
        error: "PalmPesa network error or timeout",
        details: String(err),
      },
      { status: 504 }
    );
  } finally {
    clearTimeout(timer);
  }

  const rawText = await res.text().catch(() => "");
  const trimmed = rawText.trim();

  if (trimmed.startsWith("<")) {
    console.log(
      "PALMPESA_INITIATE_HTML",
      JSON.stringify({ status: res.status, endpoint })
    );
    return NextResponse.json(
      {
        ok: false,
        error: "PalmPesa returned HTML instead of JSON (check API endpoint)",
        status: res.status,
        endpoint,
      },
      { status: 502 }
    );
  }

  let data: Record<string, unknown> = {};
  try {
    data = trimmed ? (JSON.parse(trimmed) as Record<string, unknown>) : {};
  } catch {
    data = { rawText: trimmed };
  }

  const nested =
    data?.data && typeof data.data === "object"
      ? (data.data as Record<string, unknown>)
      : undefined;

  console.log(
    "PALMPESA_INITIATE",
    JSON.stringify({ status: res.status, ok: res.ok, endpoint, data })
  );

  const explicitFailure =
    data?.success === false ||
    data?.ok === false ||
    String(data?.status || "").toLowerCase() === "error" ||
    String(data?.status || "").toLowerCase() === "failed";

  if (!res.ok || explicitFailure) {
    return NextResponse.json(
      {
        ok: false,
        error:
          pickString(data, ["message", "error"]) ||
          pickString(nested, ["message", "error"]) ||
          "PalmPesa rejected payment",
        status: res.status,
        details: data,
      },
      { status: 502 }
    );
  }

  const orderId =
    pickString(data, ["order_id", "orderId", "reference"]) ||
    pickString(nested, ["order_id", "orderId", "reference"]) ||
    transactionId;

  const checkoutUrl =
    pickString(data, ["checkout_url", "payment_url", "checkoutUrl", "url"]) ||
    pickString(nested, ["checkout_url", "payment_url", "checkoutUrl", "url"]);

  const orderRecord = JSON.stringify({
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
  });

  const ttl = 60 * 60 * 24;
  await kv.put(`MK_ORDER:${orderId}`, orderRecord, { expirationTtl: ttl });
  if (transactionId !== orderId) {
    await kv.put(`MK_ORDER:${transactionId}`, orderRecord, {
      expirationTtl: ttl,
    });
  }

  return NextResponse.json({
    ok: true,
    orderId,
    transactionId,
    planType,
    planDays,
    amount,
    currency: "TZS",
    checkoutUrl,
    palmPesa: data,
  });
}
