import { NextResponse } from "next/server";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

export type OrderRecord = {
  orderId: string;
  postId: string;
  expectedAmountTzs: number;
  amountPaidTzs: number;
  status: string;
  unlocked: boolean;
  updatedAt: string;
};

const TMP_STORE_PATH = path.join("/tmp", "moviekitonga-infinitypay-orders.json");

function getKvConfig() {
  const url =
    process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL ||
    "";
  const token =
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    "";
  return { url: url.replace(/\/+$/, ""), token };
}

async function readLocalStore(): Promise<Record<string, OrderRecord>> {
  try {
    const raw = await fs.readFile(TMP_STORE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function writeLocalStore(data: Record<string, OrderRecord>): Promise<void> {
  try {
    await fs.writeFile(TMP_STORE_PATH, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.error("Local store write error:", err);
  }
}

export async function getPersistentOrder(orderId: string): Promise<OrderRecord | null> {
  if (!orderId) return null;
  const { url, token } = getKvConfig();

  if (url && token) {
    try {
      const res = await fetch(
        `${url}/get/${encodeURIComponent(`order:${orderId}`)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.result) {
          return typeof json.result === "string"
            ? (JSON.parse(json.result) as OrderRecord)
            : (json.result as OrderRecord);
        }
      }
    } catch (err) {
      console.error("KV read error:", err);
    }
  }

  const localMap = await readLocalStore();
  return localMap[orderId] ?? null;
}

export async function savePersistentOrder(record: OrderRecord): Promise<void> {
  if (!record.orderId) return;
  const { url, token } = getKvConfig();

  if (url && token) {
    try {
      await fetch(
        `${url}/set/${encodeURIComponent(`order:${record.orderId}`)}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(record),
        }
      );
    } catch (err) {
      console.error("KV write error:", err);
    }
  }

  const localMap = await readLocalStore();
  localMap[record.orderId] = record;
  await writeLocalStore(localMap);
}

function verifySignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string | undefined
): boolean {
  if (!secret) return true;
  if (!signatureHeader) return false;

  const cleanSig = signatureHeader.replace(/^sha256=/i, "").trim();
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  try {
    return crypto.timingSafeEqual(
      Buffer.from(cleanSig),
      Buffer.from(expected)
    );
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature =
      req.headers.get("x-infinitypay-signature") ||
      req.headers.get("x-signature") ||
      req.headers.get("signature");

    const webhookSecret = process.env.INFINITYPAY_WEBHOOK_SECRET;
    if (!verifySignature(rawBody, signature, webhookSecret)) {
      return NextResponse.json(
        { ok: false, error: "Invalid signature" },
        { status: 401 }
      );
    }

    const body = rawBody ? JSON.parse(rawBody) : {};
    const data = (body.data || body) as Record<string, unknown>;

    const orderId = String(
      data.orderId ||
        data.order_id ||
        data.reference ||
        body.orderId ||
        body.order_id ||
        body.reference ||
        ""
    ).trim();

    const postId = String(
      data.postId ||
        data.post_id ||
        data.slug ||
        body.postId ||
        body.post_id ||
        ""
    ).trim();

    const amountPaidTzs = Number(
      data.amountPaidTzs ??
        data.amount_paid ??
        data.amount ??
        body.amount ??
        0
    );

    const existing = orderId ? await getPersistentOrder(orderId) : null;
    const expectedAmountTzs = Number(
      data.expectedAmountTzs ??
        data.expected_amount ??
        existing?.expectedAmountTzs ??
        amountPaidTzs
    );

    const status = String(data.status || body.event || "paid").toLowerCase();
    const isPaid =
      status.includes("paid") ||
      status.includes("success") ||
      status.includes("completed");

    const unlocked =
      Boolean(isPaid) &&
      amountPaidTzs > 0 &&
      amountPaidTzs >= expectedAmountTzs;

    const record: OrderRecord = {
      orderId,
      postId: postId || existing?.postId || "",
      expectedAmountTzs,
      amountPaidTzs,
      status: unlocked ? "paid" : status,
      unlocked,
      updatedAt: new Date().toISOString(),
    };

    if (orderId) {
      await savePersistentOrder(record);
    }

    return NextResponse.json(
      {
        ok: true,
        received: true,
        orderId: orderId || null,
        postId: record.postId || null,
        expectedAmountTzs,
        amountPaidTzs,
        unlocked,
        persistent: Boolean(getKvConfig().url && getKvConfig().token),
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Webhook error:", err);
    return NextResponse.json(
      { ok: false, error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}

export async function GET() {
  const { url, token } = getKvConfig();
  return NextResponse.json(
    {
      ok: true,
      endpoint: "/api/payments/webhook",
      persistentKvConfigured: Boolean(url && token),
    },
    { status: 200 }
  );
}
