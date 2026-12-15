import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

type VaultRecord = {
  paidIds: string[];
  paidPacks: string[];
  updatedAt: number;
};

const DATA_DIR = path.join(process.cwd(), "data");
const VAULT_FILE = path.join(DATA_DIR, "member-vault.json");
const vaultMap = new Map<string, VaultRecord>();

function sanitizeMemberKey(raw: unknown): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9@._+-]/g, "")
    .slice(0, 80);
}

function sanitizeList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const cleaned = raw
    .map((item) => String(item || "").trim().slice(0, 120))
    .filter(Boolean);
  return Array.from(new Set(cleaned)).slice(0, 200);
}

async function loadVaultFromDisk() {
  try {
    const raw = await fs.readFile(VAULT_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      for (const [k, v] of Object.entries(parsed as Record<string, VaultRecord>)) {
        const cleanKey = sanitizeMemberKey(k);
        if (!cleanKey || !v || typeof v !== "object") continue;
        const existing = vaultMap.get(cleanKey);
        const mergedIds = Array.from(
          new Set([...(existing?.paidIds ?? []), ...sanitizeList(v.paidIds)])
        ).slice(0, 200);
        const mergedPacks = Array.from(
          new Set([...(existing?.paidPacks ?? []), ...sanitizeList(v.paidPacks)])
        ).slice(0, 200);
        vaultMap.set(cleanKey, {
          paidIds: mergedIds,
          paidPacks: mergedPacks,
          updatedAt: Math.max(Number(existing?.updatedAt || 0), Number(v.updatedAt || 0)),
        });
      }
    }
  } catch {
    // Fallback ikiwa faili bado halipo
  }
}

async function saveVaultToDisk() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const obj: Record<string, VaultRecord> = {};
    for (const [k, v] of vaultMap.entries()) {
      obj[k] = v;
    }
    await fs.writeFile(VAULT_FILE, JSON.stringify(obj, null, 2), "utf8");
  } catch {
    // Fallback ikiwa disk haipatikani
  }
}

export async function GET(req: NextRequest) {
  await loadVaultFromDisk();
  const memberKey = sanitizeMemberKey(
    req.nextUrl.searchParams.get("memberKey")
  );

  if (!memberKey || memberKey.length < 3) {
    return NextResponse.json(
      { error: "Invalid memberKey" },
      { status: 400 }
    );
  }

  const record = vaultMap.get(memberKey);

  return NextResponse.json(
    {
      memberKey,
      paidIds: record?.paidIds ?? [],
      paidPacks: record?.paidPacks ?? [],
      updatedAt: record?.updatedAt ?? null,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}

export async function POST(req: NextRequest) {
  try {
    await loadVaultFromDisk();
    const body = (await req.json()) as Record<string, unknown>;
    const memberKey = sanitizeMemberKey(body?.memberKey);

    if (!memberKey || memberKey.length < 3) {
      return NextResponse.json(
        { error: "Invalid memberKey" },
        { status: 400 }
      );
    }

    const existing = vaultMap.get(memberKey);

    const mergedIds = Array.from(
      new Set([
        ...(existing?.paidIds ?? []),
        ...sanitizeList(body?.paidIds),
      ])
    ).slice(0, 200);

    const mergedPacks = Array.from(
      new Set([
        ...(existing?.paidPacks ?? []),
        ...sanitizeList(body?.paidPacks),
      ])
    ).slice(0, 200);

    const updated: VaultRecord = {
      paidIds: mergedIds,
      paidPacks: mergedPacks,
      updatedAt: Date.now(),
    };

    vaultMap.set(memberKey, updated);
    await saveVaultToDisk();

    return NextResponse.json(
      {
        ok: true,
        memberKey,
        paidIds: mergedIds,
        paidPacks: mergedPacks,
        updatedAt: updated.updatedAt,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }
}
