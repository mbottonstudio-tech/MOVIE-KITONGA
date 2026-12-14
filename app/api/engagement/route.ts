import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

export type EngagementRecord = {
  views: number;
  likes: number;
  updatedAt: number;
};

type EngagementStore = Record<string, EngagementRecord>;

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "engagement.json");

// Hifadhi ya muda kwenye memory kama fallback
const memoryStore: EngagementStore = {};

async function readStore(): Promise<EngagementStore> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      Object.assign(memoryStore, parsed);
      return { ...memoryStore };
    }
  } catch {
    // Ikiwa faili bado haijaundwa, tumia memoryStore
  }
  return { ...memoryStore };
}

async function writeStore(store: EngagementStore): Promise<void> {
  Object.assign(memoryStore, store);
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
  } catch (err) {
    console.warn("Could not persist engagement file to disk:", err);
  }
}

function normalizeId(rawId: unknown): string {
  return String(rawId ?? "").trim();
}

function sanitizeCount(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.floor(num);
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const videoId = normalizeId(searchParams.get("videoId"));
  const store = await readStore();

  if (videoId) {
    const current = store[videoId] || {
      views: 0,
      likes: 0,
      updatedAt: 0,
    };
    return NextResponse.json({
      videoId,
      views: current.views,
      likes: current.likes,
      updatedAt: current.updatedAt,
    });
  }

  return NextResponse.json({
    records: store,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const videoId = normalizeId(body?.videoId);
    const action = String(body?.action || "").toUpperCase();

    if (!videoId) {
      return NextResponse.json(
        { error: "videoId is required" },
        { status: 400 }
      );
    }

    const store = await readStore();
    const existing: EngagementRecord = store[videoId] || {
      views: 0,
      likes: 0,
      updatedAt: Date.now(),
    };

    if (action === "VIEW") {
      existing.views += 1;
      existing.updatedAt = Date.now();
    } else if (action === "LIKE") {
      const delta = body?.delta === -1 ? -1 : 1;
      existing.likes = Math.max(0, existing.likes + delta);
      existing.updatedAt = Date.now();
    } else if (action === "SYNC") {
      // Ruhusu Admin au client kusawazisha ikiwa inahitajika
      if (typeof body?.views === "number") {
        existing.views = Math.max(existing.views, sanitizeCount(body.views));
      }
      if (typeof body?.likes === "number") {
        existing.likes = Math.max(existing.likes, sanitizeCount(body.likes));
      }
      existing.updatedAt = Date.now();
    } else {
      return NextResponse.json(
        { error: "Unsupported action. Use VIEW, LIKE, or SYNC." },
        { status: 400 }
      );
    }

    store[videoId] = existing;
    await writeStore(store);

    return NextResponse.json({
      ok: true,
      videoId,
      views: existing.views,
      likes: existing.likes,
      updatedAt: existing.updatedAt,
    });
  } catch (err) {
    console.error("Engagement POST error:", err);
    return NextResponse.json(
      { error: "Failed to update engagement" },
      { status: 500 }
    );
  }
}
