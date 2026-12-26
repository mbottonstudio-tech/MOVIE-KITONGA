import { NextRequest, NextResponse } from "next/server";
import {
  buildEntitlementKey,
  checkAndBindDevice,
  getKvNamespace,
} from "@/lib/device-lock";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const accountId = String(body.accountId || body.phone || "").trim();
  const postId = String(body.postId || "").trim();
  const episodeId = String(body.episodeId || "").trim();
  const deviceId = String(body.deviceId || "").trim();

  if (!accountId || !postId || !deviceId) {
    return NextResponse.json(
      { ok: false, error: "accountId, postId, and deviceId are required" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const kv = await getKvNamespace();
  if (!kv) {
    return NextResponse.json(
      { ok: false, error: "MOVIE_KITONGA_KV binding missing" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const key = buildEntitlementKey(accountId, postId, episodeId || undefined);
  const result = await checkAndBindDevice(kv, key, deviceId, 2);

  if (!result.allowed) {
    return NextResponse.json(
      {
        ok: false,
        allowed: false,
        code: result.error || "DEVICE_LIMIT_REACHED",
        message:
          "Akaunti hii tayari inatumika kwenye vifaa 2 (mfano simu na PC). Kifaa kingine hakiruhusiwi.",
        devicesCount: result.devicesCount,
        maxDevices: result.maxDevices,
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      allowed: true,
      devicesCount: result.devicesCount,
      maxDevices: result.maxDevices,
    },
    { headers: NO_STORE_HEADERS }
  );
}
