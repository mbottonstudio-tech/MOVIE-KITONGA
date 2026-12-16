import { NextResponse } from "next/server";

type PushSubscriptionRecord = {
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
const memorySubscribers = new Map<string, PushSubscriptionRecord>();

function isKvNamespace(value: unknown): value is KvNamespaceLike {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.get === "function" && typeof candidate.put === "function"
  );
}

function getPushKv(): KvNamespaceLike | null {
  const g = globalThis as Record<string, unknown>;
  if (isKvNamespace(g.MOVIE_KITONGA_KV)) return g.MOVIE_KITONGA_KV;
  if (isKvNamespace(g.PUSH_KV)) return g.PUSH_KV;
  if (isKvNamespace(g.KV)) return g.KV;

  if (g.env && typeof g.env === "object") {
    const env = g.env as Record<string, unknown>;
    if (isKvNamespace(env.MOVIE_KITONGA_KV)) return env.MOVIE_KITONGA_KV;
    if (isKvNamespace(env.PUSH_KV)) return env.PUSH_KV;
    if (isKvNamespace(env.KV)) return env.KV;
  }

  return null;
}

function parseList(raw: unknown) {
  const map = new Map<string, PushSubscriptionRecord>();
  if (!Array.isArray(raw)) return map;

  for (const item of raw) {
    if (item && typeof item === "object") {
      const sub = item as PushSubscriptionRecord;
      if (typeof sub.endpoint === "string" && sub.endpoint.trim().length > 0) {
        map.set(sub.endpoint, sub);
      }
    }
  }
  return map;
}

async function readSubscribers() {
  const kv = getPushKv();
  if (kv) {
    try {
      const saved = await kv.get(KV_PUSH_KEY, { type: "json" });
      const parsed = parseList(saved);
      if (parsed.size > 0) {
        memorySubscribers.clear();
        for (const [k, v] of parsed.entries()) {
          memorySubscribers.set(k, v);
        }
        return parsed;
      }
    } catch {
      try {
        const textVal = await kv.get(KV_PUSH_KEY, { type: "text" });
        if (typeof textVal === "string" && textVal.trim()) {
          const parsedText = parseList(JSON.parse(textVal));
          memorySubscribers.clear();
          for (const [k, v] of parsedText.entries()) {
            memorySubscribers.set(k, v);
          }
          return parsedText;
        }
      } catch {
        // Tumia kumbukumbu ya muda
      }
    }
  }
  return memorySubscribers;
}

async function writeSubscribers(map: Map<string, PushSubscriptionRecord>) {
  memorySubscribers.clear();
  for (const [k, v] of map.entries()) {
    memorySubscribers.set(k, v);
  }

  const kv = getPushKv();
  if (kv) {
    await kv.put(KV_PUSH_KEY, JSON.stringify(Array.from(map.values())));
    return true;
  }
  return false;
}

export async function POST(req: Request) {
  try {
    const payload = (await req.json()) as Record<string, unknown>;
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
    const kv = getPushKv();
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
