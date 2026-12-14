import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";

const TMP_STORE_PATH = path.join("/tmp", "moviekitonga-infinitypay-orders.json");
const DEFAULT_COLLECTION_URL = "https://infinitypay.me/pay/_zOr6QhHXqcJ2zEzFDnn5A";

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
    console.error("Push local store write error:", err);
  }
}

async function saveOrderRecord(orderId: string, record: Record<string, unknown>): Promise<void> {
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
      console.error("Push KV write error:", err);
    }
  }

  const localMap = await readLocalStore();
  localMap[orderId] = record;
  await writeLocalStore(localMap);
}

function normalizePhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.startsWith("255")) return digits;
  if (digits.startsWith("0") && digits.length === 10) return `255${digits.slice(1)}`;
  if (digits.length === 9) return `255${digits}`;
  return digits;
}

function buildCollectionCheckoutUrl(params: {
  baseCollectionUrl: string;
  orderId: string;
  postId: string;
  amountTzs: number;
  phone: string;
}): string {
  const rawBase =
    params.baseCollectionUrl ||
    process.env.INFINITYPAY_COLLECTION_URL ||
    DEFAULT_COLLECTION_URL;

  try {
    const url = new URL(rawBase);
    url.searchParams.set("orderId", params.orderId);
    if (params.postId) url.searchParams.set("postId", params.postId);
    if (params.amountTzs > 0) url.searchParams.set("amount", String(params.amountTzs));
    if (params.phone) url.searchParams.set("phone", params.phone);
    return url.toString();
  } catch {
    const sep = rawBase.includes("?") ? "&" : "?";
    return `${rawBase}${sep}orderId=${encodeURIComponent(params.orderId)}&postId=${encodeURIComponent(params.postId)}&amount=${params.amountTzs}`;
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawPhone = String(body.phone || body.phoneNumber || "");
    const phone = normalizePhone(rawPhone);
    const postId = String(body.postId || body.videoId || body.slug || "").trim();
    const title = String(body.title || body.description || postId || "MOVIE KITONGA VIP").trim();
    const amountTzs = Number(body.amountTzs ?? body.amount ?? body.priceTzs ?? 200);
    const videoUrl = body.videoUrl ? String(body.videoUrl) : null;
    const customerRef = String(body.customerRef || phone || "").trim();
    const collectionUrlInput = String(body.collectionUrl || body.paymentUrl || "");

    const orderId = `MK-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const checkoutUrl = buildCollectionCheckoutUrl({
      baseCollectionUrl: collectionUrlInput,
      orderId,
      postId,
      amountTzs: Number.isFinite(amountTzs) && amountTzs > 0 ? amountTzs : 200,
      phone,
    });

    const record = {
      orderId,
      postId,
      videoId: postId,
      title,
      phone,
      customerRef,
      expectedAmountTzs: Number.isFinite(amountTzs) && amountTzs > 0 ? amountTzs : 200,
      amountPaidTzs: 0,
      status: "pending_collection",
      unlocked: false,
      checkoutUrl,
      videoUrl,
      updatedAt: new Date().toISOString(),
    };

    await saveOrderRecord(orderId, record);

    const secretKey = process.env.INFINITYPAY_SECRET_KEY || "";
    const apiBase = (process.env.INFINITYPAY_API_URL || "https://api.infinitypay.me").replace(/\/+$/, "");
    const webhookUrl =
      process.env.INFINITYPAY_WEBHOOK_URL ||
      "https://moviekitonga.com/api/payments/webhook";

    if (secretKey && phone.length >= 12) {
      try {
        const res = await fetch(`${apiBase}/api/v1/collections/push`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${secretKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            phone,
            amount: record.expectedAmountTzs,
            currency: "TZS",
            reference: orderId,
            orderId,
            description: `${title} - ${record.expectedAmountTzs} TZS`,
            callbackUrl: webhookUrl,
            webhookUrl,
          }),
        });

        const providerData = await res.json().catch(() => ({}));
        if (res.ok) {
          return NextResponse.json({
            ok: true,
            mode: "push_and_collection",
            orderId,
            phone,
            amountTzs: record.expectedAmountTzs,
            checkoutUrl,
            embedInSite: true,
            status: "pending",
            message: "Ombi limetumwa. Weka PIN kwenye simu au kamilisha kupitia dirisha la malipo hapa hapa.",
            providerResponse: providerData,
          });
        }
      } catch (err) {
        console.error("Optional STK push failed, falling back to collection link:", err);
      }
    }

    // Hata kama push API haikufanya kazi, rudi na link ya collection ili malipo yaendelee ndani ya tovuti
    return NextResponse.json({
      ok: true,
      mode: "collection_link",
      orderId,
      phone,
      amountTzs: record.expectedAmountTzs,
      checkoutUrl,
      embedInSite: true,
      status: "pending_collection",
      message: "Kamilisha malipo kupitia link ya malipo hapa hapa ili video ifunguke.",
    });
  } catch (err) {
    console.error("Push route error:", err);
    return NextResponse.json(
      { ok: false, error: "Hitilafu ya seva wakati wa kuandaa malipo" },
      { status: 500 }
    );
  }
}
