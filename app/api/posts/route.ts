import { NextResponse } from "next/server";

export type PushSubscriptionRecord = {
  endpoint: string;
  expirationTime?: number | null;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
};

type KvNamespaceLike = {
  get: (key: string, options?: { type?: "text" | "json" }) => Promise<unknown>;
  put: (key: string, value: string) => Promise<void>;
};

const KV_PUSH_KEY = "movie_kitonga_push_subscribers_v1";

// Hifadhi mbadala ya muda ikitumika tu kama KV binding haikupatikana kwenye mazingira ya majaribio
const memorySubscribers = new Map<string, PushSubscriptionRecord>();

function isKvNamespace(value: unknown): value is KvNamespaceLike {
  return Boolean(
    value &&
      typeof value === "object" &&
      typeof (value as KvNamespaceLike).get === "function" &&
      typeof (value as KvNamespaceLike).put === "function"
  );
}

async function getPushKv(): Promise<KvNamespaceLike | null> {
  const g = globalThis as Record<string, unknown>;

  if (isKvNamespace(g.MOVIE_KITONGA_KV)) return g.MOVIE_KITONGA_KV;
  if (isKvNamespace(g.PUSH_KV)) return g.PUSH_KV;
  if (isKvNamespace(g.KV)) return g.KV;

  const envObj = g.env;
  if (envObj && typeof envObj === "object") {
    const envRecord = envObj as Record<string, unknown>;
    if (isKvNamespace(envRecord.MOVIE_KITONGA_KV)) return envRecord.MOVIE_KITONGA_KV;
    if (isKvNamespace(envRecord.PUSH_KV)) return envRecord.PUSH_KV;
    if (isKvNamespace(envRecord.KV)) return envRecord.KV;
  }

  const processEnv = (
    globalThis as { process?: { env?: Record<string, unknown> } }
  ).process?.env;
  if (processEnv && isKvNamespace(processEnv.MOVIE_KITONGA_KV)) {
    return processEnv.MOVIE_KITONGA_KV;
  }

  return null;
}

function normalizeSubscriptions(
  raw: unknown
): Map<string, PushSubscriptionRecord> {
  const map = new Map<string, PushSubscriptionRecord>();
  if (!Array.isArray(raw)) return map;

  for (const item of raw) {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as PushSubscriptionRecord).endpoint === "string" &&
      (item as PushSubscriptionRecord).endpoint.trim().length > 0
    ) {
      const sub = item as PushSubscriptionRecord;
      map.set(sub.endpoint, sub);
    }
  }

  return map;
}

async function readSubscribers(): Promise<
  Map<string, PushSubscriptionRecord>
> {
  const kv = await getPushKv();
  if (kv) {
    try {
      const jsonData = await kv.get(KV_PUSH_KEY, { type: "json" });
      const parsed = normalizeSubscriptions(jsonData);
      if (parsed.size > 0) {
        memorySubscribers.clear();
        for (const [k, v] of parsed.entries()) {
          memorySubscribers.set(k, v);
        }
        return parsed;
      }
    } catch {
      try {
        const textData = await kv.get(KV_PUSH_KEY, { type: "text" });
        if (typeof textData === "string" && textData.trim()) {
          const parsedText = normalizeSubscriptions(JSON.parse(textData));
          memorySubscribers.clear();
          for (const [k, v] of parsedText.entries()) {
            memorySubscribers.set(k, v);
          }
          return parsedText;
        }
      } catch {
        // Endelea na hifadhi mbadala
      }
    }
  }

  return memorySubscribers;
}

async function writeSubscribers(
  map: Map<string, PushSubscriptionRecord>
): Promise<boolean> {
  memorySubscribers.clear();
  for (const [k, v] of map.entries()) {
    memorySubscribers.set(k, v);
  }

  const kv = await getPushKv();
  if (kv) {
    await kv.put(KV_PUSH_KEY, JSON.stringify(Array.from(map.values())));
    return true;
  }

  return false;
}

export async function POST(req: Request) {
  try {
    const payload = (await req.json()) as Record<string, unknown>;

    // 1. Kama ni mtazamaji anajiunga na push notifications
    const rawSub =
      payload?.subscription && typeof payload.subscription === "object"
        ? (payload.subscription as PushSubscriptionRecord)
        : typeof payload?.endpoint === "string"
        ? (payload as unknown as PushSubscriptionRecord)
        : null;

    if (rawSub?.endpoint) {
      const currentMap = await readSubscribers();
      const action = String(payload?.action || "").toLowerCase();

      if (action === "unsubscribe" || payload?.unsubscribe === true) {
        currentMap.delete(rawSub.endpoint);
        const saved = await writeSubscribers(currentMap);
        return NextResponse.json({
          ok: true,
          persistent: saved,
          message: "Unsubscribed from push notifications",
          totalSubscribers: currentMap.size,
        });
      }

      currentMap.set(rawSub.endpoint, {
        endpoint: rawSub.endpoint,
        expirationTime: rawSub.expirationTime ?? null,
        keys: rawSub.keys,
      });

      const saved = await writeSubscribers(currentMap);

      return NextResponse.json({
        ok: true,
        persistent: saved,
        message: "Subscribed to push notifications",
        totalSubscribers: currentMap.size,
      });
    }

    // 2. Kama ni tukio la post mpya linatumwa kwa muda husika
    const currentMap = await readSubscribers();
    const title = String(payload?.title || "MOVIE KITONGA — Post Mpya");
    const body = String(
      payload?.body || "Maudhui mapya yamechapishwa sasa hivi. Gusa kuangalia!"
    );
    const url = String(payload?.url || "/");

    return NextResponse.json({
      ok: true,
      dispatchedAt: new Date().toISOString(),
      recipientsCount: currentMap.size,
      notification: { title, body, url },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload" },
      { status: 400 }
    );
  }
}

export async function GET() {
  try {
    const kv = await getPushKv();
    const currentMap = await readSubscribers();
    return NextResponse.json({
      ok: true,
      persistent: Boolean(kv),
      totalSubscribers: currentMap.size,
    });
  } catch {
    return NextResponse.json({
      ok: true,
      persistent: false,
      totalSubscribers: memorySubscribers.size,
    });
  }
}
