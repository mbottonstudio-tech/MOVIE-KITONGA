import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type KvNamespaceLike = {
  get: (key: string, type?: "text" | "json") => Promise<unknown>;
  put: (
    key: string,
    value: string,
    opts?: { expirationTtl?: number }
  ) => Promise<void>;
};

type OrderRecord = {
  orderId: string;
  postId?: string;
  customerRef?: string;
  phone?: string;
  expectedAmountTzs?: number;
  amountPaidTzs: number;
  status: string;
  unlocked: boolean;
  paid: boolean;
  videoUrl?: string;
  updatedAt: number;
};

type CloudflareEnvWithKv = {
  MOVIE_KITONGA_KV?: KvNamespaceLike;
  PAYMENTS_KV?: KvNamespaceLike;
  ORDERS_KV?: KvNamespaceLike;
  KV?: KvNamespaceLike;
  INFINITYPAY_WEBHOOK_SECRET?: string;
  WEBHOOK_SECRET?: string;
};

async function getEnv(): Promise<CloudflareEnvWithKv> {
  try {
    const mod = await import("@opennextjs/cloudflare");
    const ctx = await mod.getCloudflareContext({ async: true });
    if (ctx?.env && typeof ctx.env === "object") {
      return ctx.env as CloudflareEnvWithKv;
    }
  } catch {
    // Fallback outside OpenNext async context
  }

  const g = globalThis as Record<string, unknown>;
  const candidates = [
    g.__env,
    (g as { env?: Record<string, unknown> }).env,
    (g as { process?: { env?: Record<string, unknown> } }).process?.env,
  ];

  for (const bag of candidates) {
    if (bag && typeof bag === "object") {
      return bag as CloudflareEnvWithKv;
    }
  }
  return {};
}

async function getKvBinding(
  env: CloudflareEnvWithKv
): Promise<KvNamespaceLike | null> {
  const binding =
    env.MOVIE_KITONGA_KV || env.PAYMENTS_KV || env.ORDERS_KV || env.KV;
  if (
    binding &&
    typeof binding.get === "function" &&
    typeof binding.put === "function"
  ) {
    return binding;
  }
  return null;
}

function normalizeRef(raw: string): string {
  return raw.trim().toLowerCase();
}

function isAuthorizedWebhook(req: Request, env: CloudflareEnvWithKv): boolean {
  const expectedSecret = (
    env.INFINITYPAY_WEBHOOK_SECRET ||
    env.WEBHOOK_SECRET ||
    ""
  ).trim();
  if (!expectedSecret) return true;

  const provided =
    req.headers.get("x-webhook-secret") ||
    req.headers.get("x-infinitypay-secret") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    "";
  return provided.trim() === expectedSecret;
}

export async function GET() {
  const env = await getEnv();
  const kv = await getKvBinding(env);
  return NextResponse.json(
    { ok: true, hasKv: Boolean(kv), bindingName: "MOVIE_KITONGA_KV" },
    { status: 200 }
  );
}

export async function POST(req: Request) {
  try {
    const env = await getEnv();
    if (!isAuthorizedWebhook(req, env)) {
      return NextResponse.json(
        { ok: false, unlocked: false, reason: "Unauthorized webhook" },
        { status: 401 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const orderId = String(
      body.orderId || body.reference || body.order_id || ""
    ).trim();
    const postId = String(
      body.postId || body.movieId || body.videoId || ""
    ).trim();
    const customerRef = String(
      body.customerRef || body.customer_ref || ""
    ).trim();
    const phone = String(body.phone || body.msisdn || "").trim();
    const status = String(
      body.status || body.paymentStatus || ""
    ).toUpperCase();
    const amountPaidRaw = Number(
      body.amountPaid ?? body.amount ?? body.totalAmount ?? 0
    );
    const amountPaid = Number.isFinite(amountPaidRaw)
      ? Math.round(amountPaidRaw)
      : 0;
    const videoUrl =
      typeof body.videoUrl === "string" ? body.videoUrl.trim() : undefined;

    const primaryRef = orderId || customerRef || phone;
    if (!primaryRef) {
      return NextResponse.json(
        { ok: false, unlocked: false, reason: "orderId inahitajika" },
        { status: 400 }
      );
    }

    const kv = await getKvBinding(env);
    const normPrimary = normalizeRef(primaryRef);
    const kvKey = `order:${normPrimary}`;
    let existing: OrderRecord | null = null;

    if (kv) {
      try {
        existing =
          ((await kv.get(`order:${primaryRef}`, "json")) as OrderRecord | null) ??
          ((await kv.get(kvKey, "json")) as OrderRecord | null);
      } catch {
        existing = null;
      }
    }

    const expectedRaw = Number(
      existing?.expectedAmountTzs ?? body.expectedAmountTzs ?? amountPaid
    );
    const expectedAmount = Number.isFinite(expectedRaw)
      ? Math.round(expectedRaw)
      : 0;

    const isCompleted = [
      "COMPLETED",
      "PAID",
      "PAID_EXACT",
      "SUCCESS",
      "SUCCEEDED",
      "SETTLED",
    ].includes(status);

    const isExactAmount =
      amountPaid > 0 && (expectedAmount <= 0 || amountPaid === expectedAmount);

    const ttl = { expirationTtl: 60 * 60 * 24 * 30 };
    const resolvedPostId = postId || existing?.postId;

    if (isCompleted && isExactAmount) {
      const record: OrderRecord = {
        orderId: primaryRef,
        postId: resolvedPostId,
        customerRef: customerRef || existing?.customerRef,
        phone: phone || existing?.phone,
        expectedAmountTzs: expectedAmount > 0 ? expectedAmount : amountPaid,
        amountPaidTzs: amountPaid,
        status: "paid_exact",
        unlocked: true,
        paid: true,
        videoUrl: videoUrl || existing?.videoUrl,
        updatedAt: Date.now(),
      };

      if (kv) {
        const serialized = JSON.stringify(record);
        const refs = Array.from(
          new Set([primaryRef, orderId, customerRef, phone].filter(Boolean))
        );
        const writes: Promise<void>[] = refs.flatMap((ref) => {
          const norm = normalizeRef(ref);
          const list = [
            kv.put(`order:${ref}`, serialized, ttl),
            kv.put(`order:${norm}`, serialized, ttl),
            kv.put(`paid_order:${ref}`, serialized, ttl),
            kv.put(`paid_order:${norm}`, serialized, ttl),
          ];
          if (resolvedPostId) {
            list.push(
              kv.put(
                `paid_movie:${normalizeRef(resolvedPostId)}:${norm}`,
                serialized,
                ttl
              )
            );
          }
          return list;
        });
        await Promise.all(writes);
      }

      return NextResponse.json({
        ok: true,
        unlocked: true,
        paid: true,
        orderId: primaryRef,
        postId: record.postId,
        amountPaidTzs: record.amountPaidTzs,
        videoUrl: record.videoUrl ?? null,
      });
    }

    const nextStatus = isCompleted ? "amount_mismatch" : status || "PENDING";
    const rejectedRecord: OrderRecord = {
      orderId: primaryRef,
      postId: resolvedPostId,
      customerRef: customerRef || existing?.customerRef,
      phone: phone || existing?.phone,
      expectedAmountTzs: expectedAmount,
      amountPaidTzs: amountPaid,
      status: nextStatus,
      unlocked: false,
      paid: false,
      videoUrl: videoUrl || existing?.videoUrl,
      updatedAt: Date.now(),
    };

    if (kv) {
      await Promise.all([
        kv.put(`order:${primaryRef}`, JSON.stringify(rejectedRecord), ttl),
        kv.put(kvKey, JSON.stringify(rejectedRecord), ttl),
      ]);
    }

    return NextResponse.json(
      {
        ok: false,
        unlocked: false,
        status: nextStatus,
        expectedAmountTzs: expectedAmount,
        amountPaidTzs: amountPaid,
        reason: isCompleted
          ? `Lipia ${expectedAmount} TZS kamili (kisizidi wala kisipungue).`
          : `Malipo bado hayajakamilika (${nextStatus}).`,
      },
      { status: isCompleted ? 400 : 202 }
    );
  } catch (err) {
    console.error("webhook error:", err);
    return NextResponse.json(
      { ok: false, unlocked: false, reason: "Taarifa ya webhook si sahihi" },
      { status: 400 }
    );
  }
}
