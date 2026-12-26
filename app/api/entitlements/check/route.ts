import { NextRequest, NextResponse } from "next/server";
import {
  buildEntitlementKey,
  checkAndBindDevice,
  getKvNamespace,
} from "@/lib/device-lock";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

type StoredPassRecord = {
  phone?: string;
  plan?: "DAY" | "WEEK" | "MONTH";
  days?: number;
  amount?: number;
  expiresAt?: number;
};

type KvReaderLike = {
  get: (key: string, type?: "text" | "json") => Promise<unknown>;
};

function normalizePhoneCandidates(raw: string): string[] {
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

async function getActiveVipPass(
  kv: unknown,
  accountId: string
): Promise<{
  active: boolean;
  phoneKey: string;
  plan?: string;
  expiresAt?: number;
} | null> {
  const reader = kv as KvReaderLike | undefined;
  if (!reader || typeof reader.get !== "function") return null;

  const now = Date.now();
  const candidates = normalizePhoneCandidates(accountId);

  for (const phoneKey of candidates) {
    try {
      const raw = await reader.get(`MK_PASS:${phoneKey}`, "json");
      if (!raw || typeof raw !== "object") continue;
      const record = raw as StoredPassRecord;
      const expiresAt = Number(record.expiresAt || 0);
      if (expiresAt > now) {
        return {
          active: true,
          phoneKey,
          plan: record.plan,
          expiresAt,
        };
      }
    } catch {}
  }

  return null;
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const accountId = String(body.accountId || body.phone || "").trim();
  const postId = String(body.postId || "").trim();
  const episodeId = String(body.episodeId || "").trim();
  const deviceId = String(body.deviceId || "").trim();

  if (!accountId || !postId || !deviceId) {
    return NextResponse.json(
      { ok: false, error: "accountId, postId, and deviceId are required" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const kv = await getKvNamespace();
  if (!kv) {
    return NextResponse.json(
      { ok: false, error: "MOVIE_KITONGA_KV binding missing" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const activePass = await getActiveVipPass(kv, accountId);
  const key = activePass?.active
    ? `pass:${activePass.phoneKey}`
    : buildEntitlementKey(accountId, postId, episodeId || undefined);

  const result = await checkAndBindDevice(kv, key, deviceId, 2);

  if (!result.allowed) {
    return NextResponse.json(
      {
        ok: false,
        allowed: false,
        code: result.error || "DEVICE_LIMIT_REACHED",
        message:
          "Akaunti hii tayari inatumika kwenye vifaa 2 (mfano simu na PC). Kifaa kingine hakiruhusiwi.",
        devicesCount: result.devicesCount,
        maxDevices: result.maxDevices,
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      allowed: true,
      accessType: activePass?.active ? "ALL_VIP_PASS" : "SINGLE_VIDEO",
      plan: activePass?.plan ?? null,
      expiresAt: activePass?.expiresAt ?? null,
      devicesCount: result.devicesCount,
      maxDevices: result.maxDevices,
    },
    { headers: NO_STORE_HEADERS }
  );
}
