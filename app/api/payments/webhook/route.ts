import { NextResponse } from "next/server";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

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

async function readLocalStore(): Promise<Record<string, Record<string, unknown>>> {
  try {
    const raw = await fs.readFile(TMP_STORE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function writeLocalStore(data: Record<string, Record<string, unknown>>): Promise<void> {
  try {
    await fs.writeFile(TMP_STORE_PATH, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.error("Webhook local store write error:", err);
  }
}

async function getOrder(orderId: string): Promise<Record<string, unknown> | null> {
  if (!orderId) return null;
  const { url, token } = getKvConfig();

  if (url && token) {
    try {
      const res = await fetch(`${url}/get/${encodeURIComponent(`order:${orderId}`)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.result) {
          return typeof json.result === "string" ? JSON.parse(json.result) : json.result;
        }
      }
    } catch (err) {
      console.error("Webhook KV read error:", err);
    }
  }

  const localMap = await readLocalStore();
  return localMap[orderId] ?? null;
}

async function saveOrder(orderId: string, record: Record<string, unknown>): Promise<void> {
  if (!orderId) return;
  const { url, token } = getKvConfig();

  if (url && token) {
    try {
      await fetch(`${url}/set/${encodeURIComponent(`order:${orderId}`)}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(record),
      });
    } catch (err) {
      console.error("Webhook KV write error:", err);
    }
  }

  const localMap = await readLocalStore();
  localMap[orderId] = record;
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
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

  try {
    return crypto.timingSafeEqual(Buffer.from(cleanSig), Buffer.from(expected));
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

    if (!verifySignature(rawBody, signature, process.env.INFINITYPAY_WEBHOOK_SECRET)) {
      return NextResponse.json({ ok: false, error: "Invalid signature" }, { status: 401 });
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

    const existing = orderId ? await getOrder(orderId) : null;

    const postId = String(
      data.postId ||
        data.post_id ||
        data.slug ||
        existing?.postId ||
        ""
    ).trim();

    const amountPaidTzs = Number(
      data.amountPaidTzs ?? data.amount_paid ?? data.amount ?? body.amount ?? 0
    );

    const expectedAmountTzs = Number(
      data.expectedAmountTzs ??
        data.expected_amount ??
        existing?.expectedAmountTzs ??
        amountPaidTzs
    );

    const statusText = String(data.status || body.event || "paid").toLowerCase();
    const isPaid =
      statusText.includes("paid") ||
      statusText.includes("success") ||
      statusText.includes("completed");

    const unlocked =
      Boolean(isPaid) &&
      amountPaidTzs > 0 &&
      (expectedAmountTzs <= 0 || amountPaidTzs >= expectedAmountTzs);

    const updatedRecord = {
      ...(existing || {}),
      orderId,
      postId,
      videoId: postId,
      expectedAmountTzs,
      amountPaidTzs,
      status: unlocked ? "paid" : statusText,
      unlocked,
      updatedAt: new Date().toISOString(),
    };

    if (orderId) {
      await saveOrder(orderId, updatedRecord);
    }

    return NextResponse.json({
      ok: true,
      received: true,
      orderId: orderId || null,
      postId: postId || null,
      unlocked,
    });
  } catch (err) {
    console.error("Webhook error:", err);
    return NextResponse.json({ ok: false, error: "Webhook failed" }, { status: 500 });
  }
}
