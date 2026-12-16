export const CREATOR_NAME = "Kamdode · Movie Kitonga";
export const CREATOR_PIN = "20031120";

const LAST_AUTHOR_KEY = "movie_kitonga_last_author_v1";
const CREATOR_UNLOCKED_KEY = "movie_kitonga_creator_unlocked_v1";
const LIKED_VIDEOS_KEY = "movie_kitonga_liked_videos_v1";
const VIEWED_SESSION_PREFIX = "movie_kitonga_viewed_v1_";

export interface CommentReply {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  isOfficial?: boolean;
}

export interface VideoComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  isOfficial?: boolean;
  replies: CommentReply[];
}

export interface VideoEngagement {
  views: number;
  likes: number;
  likedByMe: boolean;
  comments: VideoComment[];
}

function emptyEngagement(likedByMe = false): VideoEngagement {
  return { views: 0, likes: 0, likedByMe, comments: [] };
}

export function isOfficialCreatorName(name: string): boolean {
  const clean = name.trim().toLowerCase();
  if (!clean) return false;
  return (
    clean === "kamdode" ||
    clean === "officialkamdode" ||
    clean === "kamdode · movie kitonga" ||
    clean === "kamdode - movie kitonga" ||
    clean === "movie kitonga" ||
    clean === "km studio"
  );
}

export function isCreatorUnlocked(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(CREATOR_UNLOCKED_KEY) === "true";
  } catch {
    return false;
  }
}

export function unlockCreatorPin(pinInput: string): boolean {
  if (typeof window === "undefined") return false;
  if (pinInput.trim() === CREATOR_PIN) {
    localStorage.setItem(CREATOR_UNLOCKED_KEY, "true");
    localStorage.setItem(LAST_AUTHOR_KEY, CREATOR_NAME);
    return true;
  }
  return false;
}

export function lockCreatorPin(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(CREATOR_UNLOCKED_KEY);
}

export function getSavedAuthorName(): string {
  if (typeof window === "undefined") return "Mtazamaji";
  try {
    const saved = localStorage.getItem(LAST_AUTHOR_KEY);
    if (!saved || !saved.trim()) {
      return isCreatorUnlocked() ? CREATOR_NAME : "Mtazamaji";
    }
    if (isOfficialCreatorName(saved) && !isCreatorUnlocked()) {
      return "Mtazamaji";
    }
    return saved;
  } catch {
    return "Mtazamaji";
  }
}

export function saveAuthorName(name: string): void {
  if (typeof window === "undefined") return;
  const clean = name.trim();
  if (!clean) return;
  if (isOfficialCreatorName(clean) && !isCreatorUnlocked()) {
    localStorage.setItem(LAST_AUTHOR_KEY, "Mtazamaji");
    return;
  }
  localStorage.setItem(LAST_AUTHOR_KEY, clean);
}

function resolveAuthorAndOfficial(rawAuthor: string): {
  author: string;
  isOfficial: boolean;
} {
  const clean = rawAuthor.trim();
  const unlocked = isCreatorUnlocked();

  if (isOfficialCreatorName(clean)) {
    if (unlocked) {
      return {
        author: clean || CREATOR_NAME,
        isOfficial: true,
      };
    }
    return {
      author: "Mtazamaji",
      isOfficial: false,
    };
  }

  return {
    author: clean || "Mtazamaji",
    isOfficial: false,
  };
}

function readLikedMap(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LIKED_VIDEOS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLikedMap(map: Record<string, boolean>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LIKED_VIDEOS_KEY, JSON.stringify(map));
  } catch {}
}

function normalizeServerEngagement(
  raw: unknown,
  videoId: string
): VideoEngagement {
  const likedMap = readLikedMap();
  const likedByMe = Boolean(likedMap[String(videoId)]);
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const comments: VideoComment[] = Array.isArray(obj.comments)
    ? obj.comments.map((c: unknown) => {
        const item =
          c && typeof c === "object" ? (c as Record<string, unknown>) : {};
        return {
          id: String(
            item.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
          ),
          author: String(item.author ?? "Mtazamaji"),
          text: String(item.text ?? ""),
          createdAt: String(item.createdAt ?? new Date().toISOString()),
          isOfficial: Boolean(item.isOfficial),
          replies: Array.isArray(item.replies)
            ? item.replies.map((r: unknown) => {
                const rep =
                  r && typeof r === "object"
                    ? (r as Record<string, unknown>)
                    : {};
                return {
                  id: String(
                    rep.id ??
                      `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
                  ),
                  author: String(rep.author ?? "Mtazamaji"),
                  text: String(rep.text ?? ""),
                  createdAt: String(rep.createdAt ?? new Date().toISOString()),
                  isOfficial: Boolean(rep.isOfficial),
                };
              })
            : [],
        };
      })
    : [];

  return {
    views: typeof obj.views === "number" ? obj.views : 0,
    likes: typeof obj.likes === "number" ? obj.likes : 0,
    likedByMe,
    comments,
  };
}

export async function fetchVideoEngagement(
  videoId: string
): Promise<VideoEngagement> {
  if (!videoId) return emptyEngagement(false);
  try {
    const res = await fetch(
      `/api/engagement?videoId=${encodeURIComponent(videoId)}`,
      { cache: "no-store" }
    );
    if (!res.ok) return emptyEngagement(Boolean(readLikedMap()[videoId]));
    const data = await res.json();
    return normalizeServerEngagement(data, videoId);
  } catch {
    return emptyEngagement(Boolean(readLikedMap()[videoId]));
  }
}

export async function recordVideoView(
  videoId: string
): Promise<VideoEngagement> {
  if (!videoId || typeof window === "undefined") {
    return emptyEngagement(false);
  }
  const sessionKey = `${VIEWED_SESSION_PREFIX}${encodeURIComponent(videoId)}`;
  const shouldIncrement = !sessionStorage.getItem(sessionKey);
  if (shouldIncrement) {
    sessionStorage.setItem(sessionKey, "1");
  }

  try {
    const res = await fetch("/api/engagement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        videoId,
        action: shouldIncrement ? "view" : "sync",
      }),
      cache: "no-store",
    });
    if (!res.ok) return emptyEngagement(Boolean(readLikedMap()[videoId]));
    const data = await res.json();
    return normalizeServerEngagement(data, videoId);
  } catch {
    return emptyEngagement(Boolean(readLikedMap()[videoId]));
  }
}

export async function toggleVideoLikeRemote(
  videoId: string
): Promise<VideoEngagement> {
  const likedMap = readLikedMap();
  const nextLiked = !Boolean(likedMap[videoId]);
  likedMap[videoId] = nextLiked;
  writeLikedMap(likedMap);

  try {
    const res = await fetch("/api/engagement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        videoId,
        action: "like",
        delta: nextLiked ? 1 : -1,
      }),
      cache: "no-store",
    });
    if (!res.ok) return emptyEngagement(nextLiked);
    const data = await res.json();
    return normalizeServerEngagement(data, videoId);
  } catch {
    return emptyEngagement(nextLiked);
  }
}

export async function postVideoCommentRemote(
  videoId: string,
  author: string,
  text: string
): Promise<VideoEngagement> {
  const cleanText = text.trim();
  if (!cleanText || !videoId) {
    return fetchVideoEngagement(videoId);
  }

  const resolved = resolveAuthorAndOfficial(author);
  saveAuthorName(resolved.author);

  const commentPayload: VideoComment = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    author: resolved.author,
    text: cleanText,
    createdAt: new Date().toISOString(),
    isOfficial: resolved.isOfficial,
    replies: [],
  };

  try {
    const res = await fetch("/api/engagement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        videoId,
        action: "comment",
        comment: commentPayload,
      }),
      cache: "no-store",
    });
    if (!res.ok) return fetchVideoEngagement(videoId);
    const data = await res.json();
    return normalizeServerEngagement(data, videoId);
  } catch {
    return fetchVideoEngagement(videoId);
  }
}

export async function postCommentReplyRemote(
  videoId: string,
  commentId: string,
  author: string,
  text: string
): Promise<VideoEngagement> {
  const cleanText = text.trim();
  if (!cleanText || !videoId || !commentId) {
    return fetchVideoEngagement(videoId);
  }

  const resolved = resolveAuthorAndOfficial(author);
  saveAuthorName(resolved.author);

  const replyPayload: CommentReply = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    author: resolved.author,
    text: cleanText,
    createdAt: new Date().toISOString(),
    isOfficial: resolved.isOfficial,
  };

  try {
    const res = await fetch("/api/engagement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        videoId,
        action: "reply",
        commentId,
        reply: replyPayload,
      }),
      cache: "no-store",
    });
    if (!res.ok) return fetchVideoEngagement(videoId);
    const data = await res.json();
    return normalizeServerEngagement(data, videoId);
  } catch {
    return fetchVideoEngagement(videoId);
  }
}
