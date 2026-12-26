import { getCloudflareContext } from "@opennextjs/cloudflare";

export interface MinimalKV {
  get<T = string>(key: string, type?: "text" | "json"): Promise<T | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ): Promise<void>;
}

export interface PalmPesaConfig {
  apiKey: string;
  userRef: string;
  baseUrl: string;
  updatedAt: number;
}

export interface VideoRecord {
  id: string;
  title: string;
  isVip: boolean;
  priceTzs: number;
}

export interface PaymentOrder {
  transactionId: string;
  videoId: string;
  userId: string;
  phone: string;
  expectedAmount: number;
  status: "pending" | "paid" | "failed";
  createdAt: number;
}

async function getKv(): Promise<MinimalKV | null> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    return (env as { MOVIE_KITONGA_KV?: MinimalKV }).MOVIE_KITONGA_KV ?? null;
  } catch {
    return null;
  }
}

export async function getPalmPesaConfig(): Promise<PalmPesaConfig> {
  const fallbackKey = process.env.PALMPESA_API_KEY || "";
  const fallbackRef = process.env.PALMPESA_USER_REF || "USR-66CF30673886";
  const fallbackUrl = process.env.PALMPESA_BASE_URL || "https://palmpesa.drmlelwa.co.tz";

  const kv = await getKv();
  if (kv) {
    const saved = await kv.get<PalmPesaConfig>("config:palmpesa", "json");
    if (saved?.apiKey) {
      return {
        apiKey: saved.apiKey,
        userRef: saved.userRef || fallbackRef,
        baseUrl: saved.baseUrl || fallbackUrl,
        updatedAt: saved.updatedAt || Date.now(),
      };
    }
  }

  return { apiKey: fallbackKey, userRef: fallbackRef, baseUrl: fallbackUrl, updatedAt: 0 };
}

export async function savePalmPesaConfig(
  apiKey: string,
  userRef?: string,
  baseUrl?: string
): Promise<PalmPesaConfig> {
  const current = await getPalmPesaConfig();
  const next: PalmPesaConfig = {
    apiKey: apiKey.trim(),
    userRef: (userRef || current.userRef || "USR-66CF30673886").trim(),
    baseUrl: (baseUrl || current.baseUrl || "https://palmpesa.drmlelwa.co.tz").trim(),
    updatedAt: Date.now(),
  };

  const kv = await getKv();
  if (kv) {
    await kv.put("config:palmpesa", JSON.stringify(next));
  }
  return next;
}

export async function saveVideoPricing(video: VideoRecord): Promise<void> {
  const kv = await getKv();
  if (!kv) return;
  await kv.put(`video:${video.id}`, JSON.stringify(video));
}

export async function getVideoPricing(videoId: string): Promise<VideoRecord | null> {
  const kv = await getKv();
  if (!kv) return null;
  return kv.get<VideoRecord>(`video:${videoId}`, "json");
}

export async function saveOrder(order: PaymentOrder): Promise<void> {
  const kv = await getKv();
  if (!kv) return;
  await kv.put(`order:${order.transactionId}`, JSON.stringify(order), {
    expirationTtl: 86400,
  });
}

export async function getOrder(transactionId: string): Promise<PaymentOrder | null> {
  const kv = await getKv();
  if (!kv) return null;
  return kv.get<PaymentOrder>(`order:${transactionId}`, "json");
}

export async function markOrderPaid(transactionId: string): Promise<void> {
  const order = await getOrder(transactionId);
  if (!order) return;
  const kv = await getKv();
  if (!kv) return;
  await kv.put(
    `order:${transactionId}`,
    JSON.stringify({ ...order, status: "paid" }),
    { expirationTtl: 86400 * 7 }
  );
}

export async function grantVipAccess(userId: string, videoId: string): Promise<void> {
  const kv = await getKv();
  if (!kv) return;
  await kv.put(`vip:${userId}:${videoId}`, "1");
}

export async function hasVipAccess(userId: string, videoId: string): Promise<boolean> {
  const kv = await getKv();
  if (!kv) return false;
  return (await kv.get(`vip:${userId}:${videoId}`)) === "1";
}
