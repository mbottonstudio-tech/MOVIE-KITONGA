import { NextRequest, NextResponse } from "next/server";

type DeviceType = "mobile" | "desktop";

type BoundDevice = {
  deviceId: string;
  deviceType: DeviceType;
  label: string;
  lastSeen: number;
};

type DeviceRecord = {
  memberKey: string;
  devices: BoundDevice[];
  updatedAt: number;
};

type KVLike = {
  get: (key: string, type?: "text" | "json") => Promise<unknown>;
  put: (key: string, value: string) => Promise<void>;
};

const MAX_DEVICES = 2;

function getKvBinding(): KVLike | null {
  const g = globalThis as unknown as Record<string, unknown>;
  const env = (g.__env ?? g.env ?? {}) as Record<string, unknown>;
  const kv = env.MK_DEVICES_KV ?? env.MOVIE_KITONGA_KV;
  if (kv && typeof (kv as KVLike).get === "function" && typeof (kv as KVLike).put === "function") {
    return kv as KVLike;
  }
  return null;
}

function normalizeMemberKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9@._+-]/g, "");
}

function detectDeviceType(ua: string, hinted?: string): DeviceType {
  if (hinted === "mobile" || hinted === "desktop") return hinted;
  return /android|iphone|ipad|ipod|mobile/i.test(ua) ? "mobile" : "desktop";
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      memberKey?: string;
      deviceId?: string;
      deviceType?: DeviceType;
      label?: string;
      removeDeviceId?: string;
    };

    const memberKey = normalizeMemberKey(String(body.memberKey || ""));
    const deviceId = String(body.deviceId || "").trim().slice(0, 120);

    if (!memberKey || !deviceId) {
      return NextResponse.json(
        { ok: false, error: "MISSING_MEMBER_OR_DEVICE" },
        { status: 400 }
      );
    }

    const kv = getKvBinding();
    if (!kv) {
      return NextResponse.json(
        { ok: false, error: "KV_NOT_CONFIGURED" },
        { status: 500 }
      );
    }

    const storageKey = `devices:${memberKey}`;
    const existing = ((await kv.get(storageKey, "json")) as DeviceRecord | null) ?? {
      memberKey,
      devices: [],
      updatedAt: Date.now(),
    };

    let devices = Array.isArray(existing.devices) ? [...existing.devices] : [];

    // Hiari: kuondoa kifaa kimoja kilichofungwa zamani
    if (body.removeDeviceId) {
      devices = devices.filter((d) => d.deviceId !== body.removeDeviceId);
    }

    const ua = req.headers.get("user-agent") || "";
    const deviceType = detectDeviceType(ua, body.deviceType);
    const now = Date.now();
    const existingIdx = devices.findIndex((d) => d.deviceId === deviceId);

    if (existingIdx >= 0) {
      devices[existingIdx] = {
        ...devices[existingIdx],
        deviceType,
        lastSeen: now,
      };
    } else {
      // Zuia vifaa 2 vya aina moja ikiwa unataka 1 simu + 1 PC pekee
      const sameTypeCount = devices.filter((d) => d.deviceType === deviceType).length;
      if (devices.length >= MAX_DEVICES || sameTypeCount >= 1) {
        return NextResponse.json(
          {
            ok: false,
            error: "DEVICE_LIMIT_REACHED",
            messageSw:
              "Akaunti hii imefikia kikomo cha vifaa 2 (simu 1 na PC 1). Ondoa kifaa kimoja au tumia namba yako.",
            messageEn:
              "This account reached the 2-device limit (1 phone + 1 PC).",
            devices,
          },
          { status: 403 }
        );
      }

      devices.push({
        deviceId,
        deviceType,
        label: String(body.label || deviceType).slice(0, 40),
        lastSeen: now,
      });
    }

    const nextRecord: DeviceRecord = {
      memberKey,
      devices,
      updatedAt: now,
    };

    await kv.put(storageKey, JSON.stringify(nextRecord));

    return NextResponse.json({
      ok: true,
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
