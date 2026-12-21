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
  data: Partial<EngagementStats> | null | undefined
): EngagementStats {
  const realViews = Math.max(0, Number(data?.realViews ?? 0) || 0);
  const realLikes = Math.max(0, Number(data?.realLikes ?? 0) || 0);
  const autoViews = Math.max(0, Number(data?.autoViews ?? 0) || 0);
  const autoLikes = Math.max(0, Number(data?.autoLikes ?? 0) || 0);
  return {
    views: Math.max(realViews + autoViews, Number(data?.views ?? 0) || 0),
    likes: Math.max(realLikes + autoLikes, Number(data?.likes ?? 0) || 0),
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
    if (!res.ok) return null;
    return normalizeStats((await res.json()) as Partial<EngagementStats>);
  } catch {
    return null;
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
    if (!res.ok) return null;
    window.sessionStorage.setItem(seenKey, String(Date.now()));
    return normalizeStats((await res.json()) as Partial<EngagementStats>);
  } catch {
    return null;
  }
}

export async function recordRealLike(
  movieId: string
): Promise<EngagementStats | null> {
  const id = String(movieId || "").trim().toLowerCase();
  if (!id || typeof window === "undefined") return null;

  const likedKey = `mk_liked_${id}`;
  if (window.localStorage.getItem(likedKey) === "1") {
    return fetchEngagementStats(id);
  }

  try {
    const res = await fetch("/api/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        movieId: id,
        visitorKey: getVisitorKey(),
        action: "real_like",
      }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    window.localStorage.setItem(likedKey, "1");
    return normalizeStats((await res.json()) as Partial<EngagementStats>);
  } catch {
    return null;
  }
}
