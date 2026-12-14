import { NextResponse } from "next/server";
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

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const phone = normalizePhone(String(body.phone || body.phoneNumber || ""));
    const postId = String(body.postId || body.videoId || body.slug || "").trim();
    const title = String(body.title || body.description || postId || "MOVIE KITONGA VIP").trim();
    const amountTzs = Number(body.amountTzs ?? body.amount ?? body.priceTzs ?? 0);
    const videoUrl = body.videoUrl ? String(body.videoUrl) : null;
    const customerRef = String(body.customerRef || phone || "").trim();

    if (!phone || phone.length < 12) {
      return NextResponse.json(
        { ok: false, error: "Namba ya simu si sahihi (mfano 0780550919)" },
        { status: 400 }
      );
    }

    if (!Number.isFinite(amountTzs) || amountTzs <= 0) {
      return NextResponse.json(
        { ok: false, error: "Kiasi cha malipo (amountTzs) kinahitajika" },
        { status: 400 }
      );
    }

    const orderId = `MK-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const secretKey = process.env.INFINITYPAY_SECRET_KEY || "";
    const apiBase = (process.env.INFINITYPAY_API_URL || "https://api.infinitypay.me").replace(/\/+$/, "");
    const webhookUrl =
      process.env.INFINITYPAY_WEBHOOK_URL ||
      "https://moviekitonga.com/api/payments/webhook";

    // Hifadhi oda ya awali kwenye hifadhi ya kudumu kabla ya kutuma ombi
    const initialRecord = {
      orderId,
      postId,
      videoId: postId,
      title,
      customerRef,
      expectedAmountTzs: amountTzs,
      amountPaidTzs: 0,
      status: "pending",
      unlocked: false,
      videoUrl,
      updatedAt: new Date().toISOString(),
    };
    await saveOrderRecord(orderId, initialRecord);

    if (!secretKey) {
      return NextResponse.json(
        {
          ok: false,
          error: "INFINITYPAY_SECRET_KEY haijawekwa kwenye Environment Variables",
          orderId,
        },
        { status: 500 }
      );
    }

    const res = await fetch(`${apiBase}/api/v1/collections/push`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        phone,
        amount: amountTzs,
        currency: "TZS",
        reference: orderId,
        orderId,
        description: `${title} - ${amountTzs} TZS`,
        callbackUrl: webhookUrl,
        webhookUrl,
      }),
    });

    const providerData = await res.json().catch(() => ({}));

    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          orderId,
          error: providerData?.message || providerData?.error || "Imeshindwa kutuma ombi la malipo",
          providerResponse: providerData,
        },
        { status: res.status || 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      orderId,
      phone,
      amountTzs,
      status: "pending",
      message: "Ombi limetumwa. Weka PIN kwenye simu kukamilisha muamala.",
      providerResponse: providerData,
    });
  } catch (err) {
    console.error("Push route error:", err);
    return NextResponse.json(
      { ok: false, error: "Hitilafu ya seva wakati wa kutuma ombi la malipo" },
      { status: 500 }
    );
  }
}
