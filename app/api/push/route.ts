import { NextResponse } from "next/server";

const KV_KEY = "movie_kitonga_push_subscribers_v1";
const memoryMap = new Map<string, Record<string, unknown>>();

function getKv() {
  const g = globalThis as Record<string, unknown>;
  const env = (g.env && typeof g.env === "object" ? g.env : g) as Record<
    string,
    unknown
  >;
  const kv = env.MOVIE_KITONGA_KV as
    | {
        get: (key: string, opts?: { type?: "text" | "json" }) => Promise<unknown>;
        put: (key: string, value: string) => Promise<void>;
      }
    | undefined;
  if (kv && typeof kv.get === "function" && typeof kv.put === "function") {
    return kv;
  }
  return null;
}

async function loadSubscribers() {
  const kv = getKv();
  if (kv) {
    try {
      const data = await kv.get(KV_KEY, { type: "json" });
      if (Array.isArray(data)) {
        memoryMap.clear();
        for (const item of data) {
          if (item && typeof item === "object" && typeof item.endpoint === "string") {
            memoryMap.set(item.endpoint, item as Record<string, unknown>);
          }
        }
      }
    } catch {
      // Tumia memoryMap kama fallback
    }
  }
  return memoryMap;
}

async function saveSubscribers(map: Map<string, Record<string, unknown>>) {
  const list = Array.from(map.values());
  const kv = getKv();
  if (kv) {
    await kv.put(KV_KEY, JSON.stringify(list));
    return true;
  }
  return false;
}

export async function POST(req: Request) {
  try {
    const payload = (await req.json()) as Record<string, unknown>;
    const sub =
      payload?.subscription && typeof payload.subscription === "object"
        ? (payload.subscription as Record<string, unknown>)
        : typeof payload?.endpoint === "string"
        ? payload
        : null;

    if (sub && typeof sub.endpoint === "string" && sub.endpoint.trim()) {
      const map = await loadSubscribers();
      const isUnsub =
        payload?.action === "unsubscribe" || payload?.unsubscribe === true;

      if (isUnsub) {
        map.delete(sub.endpoint);
      } else {
        map.set(sub.endpoint, sub);
      }

      const saved = await saveSubscribers(map);
      return NextResponse.json({
        ok: true,
        persistent: saved,
        message: isUnsub
          ? "Unsubscribed from push notifications"
          : "Subscribed to push notifications",
        totalSubscribers: map.size,
      });
    }

    const map = await loadSubscribers();
    return NextResponse.json({
      ok: true,
      dispatchedAt: new Date().toISOString(),
      recipientsCount: map.size,
      notification: {
        title: String(payload?.title || "MOVIE KITONGA — Post Mpya"),
        body: String(
          payload?.body || "Maudhui mapya yamechapishwa sasa hivi. Gusa kuangalia!"
        ),
        url: String(payload?.url || "/"),
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload" },
      { status: 400 }
    );
  }
}

export async function GET() {
  const kv = getKv();
  const map = await loadSubscribers();
  return NextResponse.json({
    ok: true,
    persistent: Boolean(kv),
    totalSubscribers: map.size,
  });
}
