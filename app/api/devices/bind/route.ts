import { NextRequest, NextResponse } from "next/server";

export type DeviceType = "mobile" | "desktop";

export interface BoundDevice {
  deviceId: string;
  deviceType: DeviceType;
  label: string;
  lastSeen: number;
  createdAt: number;
}

export interface DeviceRecord {
  memberKey: string;
  devices: BoundDevice[];
  updatedAt: number;
}

type KVNamespaceLike = {
  get: (key: string, type?: "text" | "json") => Promise<unknown>;
  put: (
    key: string,
    value: string,
    options?: { expirationTtl?: number }
  ) => Promise<void>;
};

const MAX_DEVICES = 2;
const DEVICE_TTL_SECONDS = 60 * 60 * 24 * 365; // Siku 365

function getKvNamespace(): KVNamespaceLike | null {
  const g = globalThis as unknown as Record<string, unknown>;
  const candidates: unknown[] = [
    (g.__env as Record<string, unknown> | undefined)?.MK_DEVICES_KV,
    (g.__env as Record<string, unknown> | undefined)?.MOVIE_KITONGA_KV,
    (g.env as Record<string, unknown> | undefined)?.MK_DEVICES_KV,
    (g.env as Record<string, unknown> | undefined)?.MOVIE_KITONGA_KV,
    (g.process as { env?: Record<string, unknown> } | undefined)?.env
      ?.MK_DEVICES_KV,
  ];

  for (const candidate of candidates) {
    if (
      candidate &&
      typeof (candidate as KVNamespaceLike).get === "function" &&
      typeof (candidate as KVNamespaceLike).put === "function"
    ) {
      return candidate as KVNamespaceLike;
    }
  }
  return null;
}

function normalizeMemberKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9@._+-]/g, "");
}

function detectDeviceType(userAgent: string, hinted?: string): DeviceType {
  if (hinted === "mobile" || hinted === "desktop") return hinted;
  return /android|iphone|ipad|ipod|mobile|opera mini|iemobile/i.test(userAgent)
    ? "mobile"
    : "desktop";
}

function sanitizeLabel(raw: string | undefined, type: DeviceType): string {
  const cleaned = String(raw || "").trim().slice(0, 40);
  if (cleaned) return cleaned;
  return type === "mobile" ? "Simu / Phone" : "PC / Kompyuta";
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const memberKey = normalizeMemberKey(searchParams.get("memberKey") || "");

    if (!memberKey) {
      return NextResponse.json(
        { ok: false, error: "MISSING_MEMBER_KEY" },
        { status: 400 }
      );
    }

    const kv = getKvNamespace();
    if (!kv) {
      return NextResponse.json(
        {
          ok: false,
          error: "KV_NOT_BOUND",
          messageSw:
            "Binding ya MK_DEVICES_KV haijaunganishwa kwenye Cloudflare Workers & Pages.",
          messageEn: "MK_DEVICES_KV binding is missing on Cloudflare.",
        },
        { status: 500 }
      );
    }

    const storageKey = `devices:${memberKey}`;
    const record = (await kv.get(storageKey, "json")) as DeviceRecord | null;

    return NextResponse.json({
      ok: true,
      memberKey,
      maxDevices: MAX_DEVICES,
      rule: "MAX_2_ONE_MOBILE_ONE_DESKTOP",
      devices: Array.isArray(record?.devices) ? record.devices : [],
      updatedAt: record?.updatedAt ?? 0,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "SERVER_ERROR" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      memberKey?: string;
      deviceId?: string;
      deviceType?: DeviceType;
      label?: string;
      removeDeviceId?: string;
      action?: "bind" | "remove" | "check";
    };

    const memberKey = normalizeMemberKey(String(body.memberKey || ""));
    const deviceId = String(body.deviceId || "").trim().slice(0, 128);

    if (!memberKey) {
      return NextResponse.json(
        { ok: false, error: "MISSING_MEMBER_KEY" },
        { status: 400 }
      );
    }

    const kv = getKvNamespace();
    if (!kv) {
      return NextResponse.json(
        {
          ok: false,
          error: "KV_NOT_BOUND",
          messageSw:
            "Unganisha KV namespace ya MK_DEVICES_KV kwenye Cloudflare dashboard.",
          messageEn: "Bind MK_DEVICES_KV namespace in Cloudflare dashboard.",
        },
        { status: 500 }
      );
    }

    const storageKey = `devices:${memberKey}`;
    const existing = ((await kv.get(storageKey, "json")) as DeviceRecord | null) ?? {
      memberKey,
      devices: [],
      updatedAt: Date.now(),
    };

    let devices: BoundDevice[] = Array.isArray(existing.devices)
      ? [...existing.devices]
      : [];
    const now = Date.now();

    // Kuondoa kifaa kimoja kilichofungwa zamani
    if (body.removeDeviceId) {
      const targetRemove = String(body.removeDeviceId).trim();
      devices = devices.filter((d) => d.deviceId !== targetRemove);
      const updatedRecord: DeviceRecord = {
        memberKey,
        devices,
        updatedAt: now,
      };
      await kv.put(storageKey, JSON.stringify(updatedRecord), {
        expirationTtl: DEVICE_TTL_SECONDS,
      });

      return NextResponse.json({
        ok: true,
        action: "removed",
        maxDevices: MAX_DEVICES,
        devices,
      });
    }

    if (!deviceId) {
      return NextResponse.json(
        { ok: false, error: "MISSING_DEVICE_ID" },
        { status: 400 }
      );
    }

    const ua = req.headers.get("user-agent") || "";
    const deviceType = detectDeviceType(ua, body.deviceType);
    const label = sanitizeLabel(body.label, deviceType);
    const existingIdx = devices.findIndex((d) => d.deviceId === deviceId);

    if (existingIdx >= 0) {
      devices[existingIdx] = {
        ...devices[existingIdx],
        deviceType,
        label,
        lastSeen: now,
      };
    } else {
      // Kagua kama kifaa cha aina hiyo tayari kimefungwa (1 simu + 1 PC pekee)
      const sameTypeCount = devices.filter(
        (d) => d.deviceType === deviceType
      ).length;

      if (devices.length >= MAX_DEVICES || sameTypeCount >= 1) {
        return NextResponse.json(
          {
            ok: false,
            error: "DEVICE_LIMIT_REACHED",
            maxDevices: MAX_DEVICES,
            deviceType,
            messageSw:
              sameTypeCount >= 1
                ? `Tayari una ${
                    deviceType === "mobile" ? "simu 1" : "PC 1"
                  } iliyofungwa kwenye akaunti hii. Ondoa kifaa cha zamani kwanza.`
                : "Akaunti hii imefikia kikomo cha vifaa 2 (simu 1 na PC 1).",
            messageEn:
              sameTypeCount >= 1
                ? `This account already has 1 ${deviceType} bound. Remove the old one first.`
                : "This account reached the 2-device limit (1 phone + 1 PC).",
            devices,
          },
          { status: 403 }
        );
      }

      devices.push({
        deviceId,
        deviceType,
        label,
        lastSeen: now,
        createdAt: now,
      });
    }

    if (body.action === "check") {
      const allowed = devices.some((d) => d.deviceId === deviceId);
      return NextResponse.json({
        ok: allowed,
        allowed,
        maxDevices: MAX_DEVICES,
        devices,
      });
    }

    const nextRecord: DeviceRecord = {
      memberKey,
      devices,
      updatedAt: now,
    };

    await kv.put(storageKey, JSON.stringify(nextRecord), {
      expirationTtl: DEVICE_TTL_SECONDS,
    });

    return NextResponse.json({
      ok: true,
      allowed: true,
      maxDevices: MAX_DEVICES,
      devices,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "SERVER_ERROR" },
      { status: 500 }
    );
  }
}
