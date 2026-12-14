import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type VaultRecord = {
  paidIds: string[];
  paidPacks: string[];
  updatedAt: number;
};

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

export async function GET(req: NextRequest) {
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
