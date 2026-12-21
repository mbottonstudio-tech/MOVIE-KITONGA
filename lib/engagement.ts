export interface EngagementStats {
  views: number;
  likes: number;
  realViews: number;
  realLikes: number;
  autoViews: number;
  autoLikes: number;
}

const VISITOR_KEY_STORAGE = "movie_kitonga_visitor_key_v1";
const VIEWED_SESSION_PREFIX = "mk_viewed_";
const SEEN_COOLDOWN_MS = 30 * 60 * 1000;

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) % 1_000_000_007;
  }
  return Math.abs(hash);
}

export function getMovieAutoProfile(movieId: string): {
  viewIntervalMs: number;
  likeEveryViews: number;
} {
  const cleanId = String(movieId || "").trim().toLowerCase() || "default";
  const h = hashString(cleanId);
  const viewIntervalSeconds = 22 + (h % 74); // 22s .. 95s
  const likeEveryViews = 5 + ((h >> 4) % 9); // 5 .. 13
  return {
    viewIntervalMs: viewIntervalSeconds * 1000,
    likeEveryViews,
  };
}

export function computeAutoGrowth(
  movieId: string,
  elapsedMs = 0
): { autoViews: number; autoLikes: number; nextTickMs: number } {
  const id = String(movieId || "").trim().toLowerCase();
  const { viewIntervalMs, likeEveryViews } = getMovieAutoProfile(id);
  const safeElapsed = Math.max(0, elapsedMs);

  const autoViews = 1 + Math.floor(safeElapsed / viewIntervalMs);
  const autoLikes = Math.floor(Math.max(0, autoViews - 1) / likeEveryViews);
  const nextTickMs = viewIntervalMs - (safeElapsed % viewIntervalMs);

  return { autoViews, autoLikes, nextTickMs };
}

function getVisitorKey(): string {
  if (typeof window === "undefined") return "";
  let key = window.localStorage.getItem(VISITOR_KEY_STORAGE);
  if (!key) {
    key =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VISITOR_KEY_STORAGE, key);
  }
  return key;
}

function normalizeStats(
  movieId: string,
  data: Partial<EngagementStats> | null | undefined
): EngagementStats {
  const realViews = Math.max(0, Number(data?.realViews ?? 0) || 0);
  const realLikes = Math.max(0, Number(data?.realLikes ?? 0) || 0);

  const hasServerAuto =
    typeof data?.autoViews === "number" || typeof data?.autoLikes === "number";
  const fallbackAuto = computeAutoGrowth(movieId, 0);

  const autoViews = hasServerAuto
    ? Math.max(1, Number(data?.autoViews ?? 1) || 1)
    : fallbackAuto.autoViews;
  const autoLikes = hasServerAuto
    ? Math.max(0, Number(data?.autoLikes ?? 0) || 0)
    : fallbackAuto.autoLikes;

  const totalViews = Math.max(
    realViews + autoViews,
    Number(data?.views ?? 0) || 0
  );
  const totalLikes = Math.max(
    realLikes + autoLikes,
    Number(data?.likes ?? 0) || 0
  );

  return {
    views: totalViews,
    likes: totalLikes,
    realViews,
    realLikes,
    autoViews,
    autoLikes,
  };
}

export async function fetchEngagementStats(
  movieId: string
): Promise<EngagementStats | null> {
  const id = String(movieId || "").trim().toLowerCase();
  if (!id || typeof window === "undefined") return null;

  try {
    const res = await fetch(`/api/views?movieId=${encodeURIComponent(id)}`, {
      cache: "no-store",
    });
    if (!res.ok) return normalizeStats(id, null);
    return normalizeStats(id, (await res.json()) as Partial<EngagementStats>);
  } catch {
    return normalizeStats(id, null);
  }
}

export async function recordRealView(
  movieId: string
): Promise<EngagementStats | null> {
  const id = String(movieId || "").trim().toLowerCase();
  if (!id || typeof window === "undefined") return null;

  const seenKey = `${VIEWED_SESSION_PREFIX}${id}`;
  const lastSeen = Number(window.sessionStorage.getItem(seenKey) || "0");
  if (Date.now() - lastSeen < SEEN_COOLDOWN_MS) {
    return fetchEngagementStats(id);
  }

  try {
    const res = await fetch("/api/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        movieId: id,
        visitorKey: getVisitorKey(),
        action: "real_view",
      }),
      cache: "no-store",
    });
    if (!res.ok) return normalizeStats(id, null);
    window.sessionStorage.setItem(seenKey, String(Date.now()));
    return normalizeStats(id, (await res.json()) as Partial<EngagementStats>);
  } catch {
    return normalizeStats(id, null);
  }
}

export async function recordRealLike(
  movieId: string
): Promise<EngagementStats | null> {
  const id = String(movieId || "").trim().toLowerCase();
  if (!id || typeof window === "undefined") return null;

  const likedKey = `mk_liked_${id}`;
  const alreadyLiked = window.localStorage.getItem(likedKey) === "1";
  const action = alreadyLiked ? "real_unlike" : "real_like";

  try {
    const res = await fetch("/api/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        movieId: id,
        visitorKey: getVisitorKey(),
        action,
      }),
      cache: "no-store",
    });
    if (!res.ok) return normalizeStats(id, null);
    if (alreadyLiked) {
      window.localStorage.removeItem(likedKey);
    } else {
      window.localStorage.setItem(likedKey, "1");
    }
    return normalizeStats(id, (await res.json()) as Partial<EngagementStats>);
  } catch {
    return normalizeStats(id, null);
  }
}
