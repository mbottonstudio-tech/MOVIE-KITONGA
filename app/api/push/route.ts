import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type PushSubscriptionJSON = {
  endpoint: string;
  expirationTime?: number | null;
  keys?: {
    p256dh: string;
    auth: string;
  };
};

type BroadcastHistoryItem = {
  id: string;
  title: string;
  body: string;
  url: string;
  icon: string;
  sentAt: string;
  totalSubscribers: number;
};

type KVNamespaceLike = {
  get(key: string, type?: "text" | "json"): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: { prefix?: string; cursor?: string }): Promise<{
    keys: { name: string }[];
    list_complete: boolean;
    cursor?: string;
  }>;
};

type EnvBindings = {
  PUSH_KV?: KVNamespaceLike;
  PUSH_RELAY_URL?: string;
  ADMIN_PUSH_TOKEN?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
};

const SUB_PREFIX = "sub:";
const HISTORY_PREFIX = "history:";

async function getEnv(): Promise<EnvBindings> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    return (ctx?.env ?? {}) as EnvBindings;
  } catch {
    return {};
  }
}

function subKeyFromEndpoint(endpoint: string): string {
  const bytes = new TextEncoder().encode(endpoint);
  let hash = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 16777619);
  }
  return `${SUB_PREFIX}${(hash >>> 0).toString(16)}`;
}

async function listAllSubscriptions(
  kv: KVNamespaceLike
): Promise<{ key: string; sub: PushSubscriptionJSON }[]> {
  const results: { key: string; sub: PushSubscriptionJSON }[] = [];
  let cursor: string | undefined;

  do {
    const page = await kv.list({ prefix: SUB_PREFIX, cursor });
    for (const entry of page.keys) {
      const raw = (await kv.get(entry.name, "json")) as PushSubscriptionJSON | null;
      if (raw?.endpoint && raw.keys?.p256dh && raw.keys?.auth) {
        results.push({ key: entry.name, sub: raw });
      }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  return results;
}

async function listRecentHistory(kv: KVNamespaceLike, limit = 20): Promise<BroadcastHistoryItem[]> {
  const keys: string[] = [];
  let cursor: string | undefined;

  do {
    const page = await kv.list({ prefix: HISTORY_PREFIX, cursor });
    for (const entry of page.keys) {
      keys.push(entry.name);
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  keys.sort().reverse();
  const selected = keys.slice(0, limit);
  const items: BroadcastHistoryItem[] = [];

  for (const key of selected) {
    const raw = (await kv.get(key, "json")) as BroadcastHistoryItem | null;
    if (raw?.title) {
      items.push(raw);
    }
  }

  return items;
}

export async function GET() {
  const env = await getEnv();
  if (!env.PUSH_KV) {
    return NextResponse.json({ error: "PUSH_KV binding haijapatikana." }, { status: 500 });
  }

  const [subs, history] = await Promise.all([
    listAllSubscriptions(env.PUSH_KV),
    listRecentHistory(env.PUSH_KV, 20),
  ]);

  return NextResponse.json({
    ok: true,
    subscribers: subs.length,
    history,
  });
}

export async function POST(req: NextRequest) {
  const env = await getEnv();
  const kv = env.PUSH_KV;
  if (!kv) {
    return NextResponse.json({ error: "PUSH_KV binding haijapatikana." }, { status: 500 });
  }

  let body: {
    action?: "subscribe" | "unsubscribe" | "broadcast";
    subscription?: PushSubscriptionJSON | null;
    title?: string;
    body?: string;
    url?: string;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON batili." }, { status: 400 });
  }

  const action = body.action ?? (body.subscription ? "subscribe" : "broadcast");

  if (action === "subscribe") {
    const sub = body.subscription;
    if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
      return NextResponse.json(
        { error: "Subscription halisi yenye keys.p256dh na keys.auth inahitajika." },
        { status: 400 }
      );
    }

    await kv.put(subKeyFromEndpoint(sub.endpoint), JSON.stringify(sub));
    return NextResponse.json({ ok: true, saved: true });
  }

  if (action === "unsubscribe") {
    const endpoint = body.subscription?.endpoint;
    if (!endpoint) {
      return NextResponse.json({ error: "Endpoint inahitajika." }, { status: 400 });
    }
    await kv.delete(subKeyFromEndpoint(endpoint));
    return NextResponse.json({ ok: true, removed: true });
  }

  if (action === "broadcast") {
    const authHeader = req.headers.get("authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (env.ADMIN_PUSH_TOKEN && token !== env.ADMIN_PUSH_TOKEN) {
      return NextResponse.json({ error: "Huna ruhusa ya kutuma broadcast." }, { status: 401 });
    }

    const subs = await listAllSubscriptions(kv);
    const now = new Date().toISOString();
    const historyId = `${Date.now()}`;
    const payload: BroadcastHistoryItem = {
      id: historyId,
      title: body.title || "MOVIE KITONGA",
      body: body.body || "Kuna post mpya imewekwa sasa hivi.",
      url: body.url || "/",
      icon: "/logo.png",
      sentAt: now,
      totalSubscribers: subs.length,
    };

    await kv.put(`${HISTORY_PREFIX}${historyId}`, JSON.stringify(payload));

    let sent = 0;
    let removed = 0;
    let failed = 0;

    if (env.PUSH_RELAY_URL && subs.length > 0) {
      const relayRes = await fetch(env.PUSH_RELAY_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(env.ADMIN_PUSH_TOKEN ? { Authorization: `Bearer ${env.ADMIN_PUSH_TOKEN}` } : {}),
        },
        body: JSON.stringify({
          subscriptions: subs.map((s) => s.sub),
          payload,
          vapid: {
            publicKey: env.VAPID_PUBLIC_KEY,
            privateKey: env.VAPID_PRIVATE_KEY,
            subject: env.VAPID_SUBJECT,
          },
        }),
      });

      if (relayRes.ok) {
        const relayData = (await relayRes.json().catch(() => ({}))) as {
          sent?: number;
          failed?: number;
          expiredEndpoints?: string[];
        };
        sent = Number(relayData.sent || 0);
        failed = Number(relayData.failed || 0);
        for (const ep of relayData.expiredEndpoints || []) {
          await kv.delete(subKeyFromEndpoint(ep));
          removed++;
        }
      } else {
        failed = subs.length;
      }
    } else {
      failed = subs.length;
    }

    return NextResponse.json({
      ok: true,
      totalSubscribers: subs.length,
      sent,
      removed,
      failed,
      historyItem: payload,
      note: env.PUSH_RELAY_URL
        ? "Imetumwa kupitia PUSH_RELAY_URL na kuhifadhiwa KV."
        : "Historia imehifadhiwa KV; weka PUSH_RELAY_URL kwa push za simu duniani kote.",
    });
  }

  return NextResponse.json({ error: "Action haijulikani." }, { status: 400 });
}
