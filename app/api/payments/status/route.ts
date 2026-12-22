import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type UnlockedOrderRecord = {
  orderId: string;
  videoId?: string;
  postId?: string;
  customerRef?: string;
  unlocked?: boolean;
  paid?: boolean;
  videoUrl?: string;
};

type KvNamespaceLike = {
  get: (key: string, type?: "text" | "json") => Promise<unknown>;
};

function getKvBinding(): KvNamespaceLike | null {
  const g = globalThis as Record<string, unknown>;
  const candidates = [
    g.__env,
    (g as { env?: Record<string, unknown> }).env,
    (g as { process?: { env?: Record<string, unknown> } }).process?.env,
  ];

  for (const bag of candidates) {
    if (!bag || typeof bag !== "object") continue;
    const record = bag as Record<string, unknown>;
    for (const key of ["PAYMENTS_KV", "ORDERS_KV", "KV", "MOVIE_KITONGA_KV"]) {
      const binding = record[key] as KvNamespaceLike | undefined;
      if (binding && typeof binding.get === "function") {
        return binding;
      }
    }
  }
  return null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const orderId = String(searchParams.get("orderId") || "").trim();
  const customerRef = String(searchParams.get("customerRef") || "").trim();

  if (!orderId) {
    return NextResponse.json(
      { unlocked: false, videoUrl: null, reason: "orderId inahitajika" },
      { status: 400 }
    );
  }

  const kv = getKvBinding();
  let record: UnlockedOrderRecord | null = null;

  if (kv) {
    try {
      const raw = (await kv.get(`order:${orderId}`, "json")) as
        | UnlockedOrderRecord
        | null;
      if (raw && typeof raw === "object") {
        record = raw;
      }
    } catch {
      record = null;
    }
  }

  const isUnlocked = Boolean(record?.unlocked || record?.paid);
  if (!record || !isUnlocked) {
    return NextResponse.json({
      unlocked: false,
      videoUrl: null,
    });
  }

  if (record.customerRef && customerRef && record.customerRef !== customerRef) {
    return NextResponse.json(
      { unlocked: false, videoUrl: null, reason: "customerRef hailingani" },
      { status: 403 }
    );
  }

  return NextResponse.json({
    unlocked: true,
    videoUrl: record.videoUrl || null,
    videoId: record.videoId || record.postId || null,
  });
}
