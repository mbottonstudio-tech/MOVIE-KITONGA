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
  ADMIN_PUSH_TOKEN?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
};

const SUB_PREFIX = "sub:";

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
      if (raw?.endpoint) {
        results.push({ key: entry.name, sub: raw });
      }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  return results;
}

export async function GET() {
  const env = await getEnv();
  if (!env.PUSH_KV) {
    return NextResponse.json({ error: "PUSH_KV binding haijapatikana." }, { status: 500 });
  }
  const subs = await listAllSubscriptions(env.PUSH_KV);
  return NextResponse.json({ ok: true, subscribers: subs.length });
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

    const key = subKeyFromEndpoint(sub.endpoint);
    await kv.put(key, JSON.stringify(sub));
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

    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) {
      return NextResponse.json(
        { error: "Weka VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, na VAPID_SUBJECT kwenye Worker secrets." },
        { status: 500 }
      );
    }

    const subs = await listAllSubscriptions(kv);
    const payload = {
      title: body.title || "MOVIE KITONGA",
      body: body.body || "Kuna post mpya imewekwa sasa hivi.",
      url: body.url || "/",
      icon: "/Gemini_Generated_Image_tx43s8tx43s8tx43_2.png",
    };

    let sent = 0;
    let removed = 0;
    let failed = 0;

    for (const item of subs) {
      try {
        // Kumbuka: Browser push services zinahitaji RFC 8291 encryption + VAPID JWT.
        // Kama bado hujaunganisha sender ya Web Push, usitume payload tupu isiyo-encrypted.
        void payload;
        failed++;
      } catch {
        failed++;
      }
    }

    return NextResponse.json({
      ok: true,
      totalSubscribers: subs.length,
      sent,
      removed,
      failed,
      note: "Subscriptions zimehifadhiwa KV; unganisha Web Push sender (RFC 8291) ili kutuma kwenye simu.",
    });
  }

  return NextResponse.json({ error: "Action haijulikani." }, { status: 400 });
}
