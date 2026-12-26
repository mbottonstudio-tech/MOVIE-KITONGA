import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

type KVLike = {
  get(key: string): Promise<string | null>;
};

type PassRecord = {
  phone?: string;
  plan?: "DAY" | "WEEK" | "MONTH";
  days?: number;
  amount?: number;
  expiresAt?: number;
  updatedAt?: number;
  orderId?: string;
};

function safeParseJson(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function normalizePhoneCandidates(raw: unknown): string[] {
  const digits = String(raw || "").replace(/\D/g, "");
  const candidates = new Set<string>();
  if (digits) candidates.add(digits);
  if (digits.startsWith("0") && digits.length === 10) {
    candidates.add(`255${digits.slice(1)}`);
  }
  if (digits.startsWith("255") && digits.length === 12) {
    candidates.add(`0${digits.slice(3)}`);
  }
  return Array.from(candidates);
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

async function loadActivePass(
  kv: KVLike,
  phoneRaw: unknown
): Promise<{
  pass: PassRecord | null;
  passActive: boolean;
}> {
  const now = Date.now();
  const candidates = normalizePhoneCandidates(phoneRaw);

  for (const phoneKey of candidates) {
    const raw = await kv.get(`MK_PASS:${phoneKey}`);
    const parsed = safeParseJson(raw) as PassRecord | null;
    if (!parsed) continue;
    const expiresAt = Number(parsed.expiresAt || 0);
    if (expiresAt > now) {
      return { pass: parsed, passActive: true };
    }
    return { pass: parsed, passActive: false };
  }

  return { pass: null, passActive: false };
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
  const orderRaw = await kv.get(`MK_ORDER:${orderId}`);

  const payment = safeParseJson(paidRaw);
  const order = safeParseJson(orderRaw);

  const phoneSource =
    payment?.phone ??
    payment?.customerRef ??
    order?.phone ??
    order?.customerRef ??
    "";

  const { pass, passActive } = await loadActivePass(kv, phoneSource);

  const planType = String(
    payment?.planType ??
      order?.planType ??
      pass?.plan ??
      "MOVIE"
  ).toUpperCase();

  const planDays = Number(
    payment?.planDays ?? order?.planDays ?? pass?.days ?? 0
  );

  if (payment) {
    return NextResponse.json(
      {
        ok: true,
        paid: true,
        status: "PAID",
        planType,
        planDays,
        expiresAt: passActive ? Number(pass?.expiresAt || 0) : null,
        passActive,
        payment,
        order,
        pass,
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  const isPaid =
    String(order?.status || "").toLowerCase() === "paid" ||
    String(order?.status || "").toLowerCase() === "completed";

  return NextResponse.json(
    {
      ok: true,
      paid: isPaid,
      status: isPaid ? "PAID" : String(order?.status || "PENDING"),
      planType,
      planDays,
      expiresAt: passActive ? Number(pass?.expiresAt || 0) : null,
      passActive,
      order,
      pass,
    },
    { headers: NO_STORE_HEADERS }
  );
}
