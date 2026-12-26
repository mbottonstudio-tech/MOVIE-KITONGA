import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type KVNamespaceLike = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
};

type VerifyPayload = {
  orderId?: string;
  customerRef?: string;
  phone?: string;
  movieId?: string;
  deviceId?: string;
  deviceToken?: string;
  action?: "bind" | "check";
};

type SessionRecord = {
  activeDeviceId: string;
  activeDeviceToken: string;
  updatedAt: number;
  paidMovies: string[];
};

const ALLOW_TAKEOVER = true;
const TTL_SECONDS = 60 * 60 * 24 * 30;

function normalizeMemberKey(raw?: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
}

function getKV(): KVNamespaceLike | null {
  try {
    const ctx = getCloudflareContext();
    const env = ctx?.env as Record<string, unknown> | undefined;
    return (env?.MK_KV as KVNamespaceLike | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const kv = getKV();
  if (!kv) {
    return NextResponse.json(
      { ok: false, error: "MK_KV binding missing" },
      { status: 500 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as VerifyPayload;
  const orderId = String(body.orderId || "").trim();
  const movieId = String(body.movieId || "").trim();
  const deviceId = String(body.deviceId || "").trim();
  const clientToken = String(body.deviceToken || "").trim();
  const action = body.action || "bind";
  const memberKey = normalizeMemberKey(body.phone || body.customerRef);

  if (!deviceId) {
    return NextResponse.json(
      { ok: false, error: "deviceId required" },
      { status: 400 }
    );
  }

  let paidOrderMovies: string[] = [];
  if (orderId) {
    const paidRaw = await kv.get(`MK_PAID:${orderId}`);
    if (!paidRaw) {
      return NextResponse.json({ paid: false, unlocked: false });
    }
    try {
      const parsed = JSON.parse(paidRaw) as {
        movieId?: string;
        movieIds?: string[];
      };
      if (Array.isArray(parsed.movieIds)) paidOrderMovies = parsed.movieIds.map(String);
      else if (parsed.movieId) paidOrderMovies = [String(parsed.movieId)];
    } catch {
      if (movieId) paidOrderMovies = [movieId];
    }
  }

  const lockKey = memberKey
    ? `MK_VIP_LOCK:MEMBER:${memberKey}`
    : `MK_VIP_LOCK:ORDER:${orderId}`;

  const existingRaw = await kv.get(lockKey);
  const existing: SessionRecord | null = existingRaw
    ? (JSON.parse(existingRaw) as SessionRecord)
    : null;

  const mergedMovies = Array.from(
    new Set([
      ...(existing?.paidMovies || []),
      ...paidOrderMovies,
      ...(movieId ? [movieId] : []),
    ])
  );

  if (action === "check" && existing) {
    const valid =
      existing.activeDeviceId === deviceId &&
      existing.activeDeviceToken === clientToken;

    if (!valid) {
      return NextResponse.json(
        {
          paid: false,
          unlocked: false,
          revoked: true,
          code: "DEVICE_REVOKED",
          message: "Akaunti/VIP imehamia kifaa kingine (Kifaa 1 tu).",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      paid: true,
      unlocked: true,
      deviceToken: existing.activeDeviceToken,
      paidMovies: mergedMovies,
    });
  }

  if (existing && existing.activeDeviceId !== deviceId && !ALLOW_TAKEOVER) {
    return NextResponse.json(
      {
        paid: false,
        unlocked: false,
        code: "DEVICE_LIMIT_REACHED",
        message: "VIP imeshafungwa kwenye kifaa kingine (Kifaa 1 tu).",
      },
      { status: 409 }
    );
  }

  const newToken = `dt_${crypto.randomUUID()}`;
  const nextSession: SessionRecord = {
    activeDeviceId: deviceId,
    activeDeviceToken: newToken,
    updatedAt: Date.now(),
    paidMovies: mergedMovies,
  };

  await kv.put(lockKey, JSON.stringify(nextSession), {
    expirationTtl: TTL_SECONDS,
  });

  return NextResponse.json({
    paid: true,
    unlocked: true,
    deviceToken: newToken,
    paidMovies: mergedMovies,
  });
}
