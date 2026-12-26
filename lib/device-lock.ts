import { getCloudflareContext } from "@opennextjs/cloudflare";

export type KVDeviceLike = {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ): Promise<void>;
};

export type DeviceLockRecord = {
  devices: string[];
  updatedAt: number;
};

const ENTITLEMENT_TTL_SECONDS = 60 * 60 * 24 * 30;

export async function getKvNamespace(): Promise<KVDeviceLike | null> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    const env = (ctx?.env || {}) as Record<string, unknown>;
    const kv = (env.MOVIE_KITONGA_KV || env.KV) as KVDeviceLike | undefined;
    if (kv && typeof kv.get === "function" && typeof kv.put === "function") {
      return kv;
    }
  } catch {
    try {
      const ctx = getCloudflareContext();
      const env = (ctx?.env || {}) as Record<string, unknown>;
      const kv = (env.MOVIE_KITONGA_KV || env.KV) as KVDeviceLike | undefined;
      if (kv && typeof kv.get === "function" && typeof kv.put === "function") {
        return kv;
      }
    } catch {}
  }
  return null;
}

export function normalizeAccountId(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return `255${digits.slice(1)}`;
  }
  return raw.trim().toLowerCase();
}

export function buildEntitlementKey(
  accountId: string,
  postId: string,
  episodeId?: string
): string {
  const scope = episodeId ? `${postId}:${episodeId}` : postId;
  return `MK_ENTITLEMENT:${normalizeAccountId(accountId)}:${scope.toLowerCase()}`;
}

export async function checkAndBindDevice(
  kv: KVDeviceLike,
  key: string,
  deviceId: string,
  maxDevices = 2
): Promise<{
  allowed: boolean;
  devicesCount: number;
  maxDevices: number;
  error?: string;
}> {
  const cleanDeviceId = deviceId.trim();
  if (!cleanDeviceId) {
    return {
      allowed: false,
      devicesCount: 0,
      maxDevices,
      error: "MISSING_DEVICE_ID",
    };
  }

  const raw = await kv.get(key);
  let record: DeviceLockRecord = { devices: [], updatedAt: Date.now() };

  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<DeviceLockRecord>;
      record = {
        devices: Array.isArray(parsed.devices) ? parsed.devices : [],
        updatedAt: Number(parsed.updatedAt || Date.now()),
      };
    } catch {
      record = { devices: [], updatedAt: Date.now() };
    }
  }

  if (record.devices.includes(cleanDeviceId)) {
    return {
      allowed: true,
      devicesCount: record.devices.length,
      maxDevices,
    };
  }

  if (record.devices.length >= maxDevices) {
    return {
      allowed: false,
      devicesCount: record.devices.length,
      maxDevices,
      error: "DEVICE_LIMIT_REACHED",
    };
  }

  const nextDevices = [...record.devices, cleanDeviceId];
  await kv.put(
    key,
    JSON.stringify({ devices: nextDevices, updatedAt: Date.now() }),
    { expirationTtl: ENTITLEMENT_TTL_SECONDS }
  );

  return {
    allowed: true,
    devicesCount: nextDevices.length,
    maxDevices,
  };
}
