export const CREATOR_NAME = "Kamdode · Movie Kitonga";
export const CREATOR_PIN = "20031120";

const LAST_AUTHOR_KEY = "movie_kitonga_last_author_v1";
const CREATOR_UNLOCKED_KEY = "movie_kitonga_creator_unlocked_v1";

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

const ENGAGEMENT_PREFIX = "movie_kitonga_engagement_v1_";
const VIEWED_SESSION_PREFIX = "movie_kitonga_viewed_v1_";

function getStorageKey(videoId: string): string {
  return `${ENGAGEMENT_PREFIX}${encodeURIComponent(videoId)}`;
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

export function getVideoEngagement(videoId: string): VideoEngagement {
  if (typeof window === "undefined") {
    return { views: 0, likes: 0, likedByMe: false, comments: [] };
  }
  try {
    const raw = localStorage.getItem(getStorageKey(videoId));
    if (!raw) {
      return { views: 0, likes: 0, likedByMe: false, comments: [] };
    }
    const parsed = JSON.parse(raw);
    const normalizedComments: VideoComment[] = Array.isArray(parsed.comments)
      ? parsed.comments.map((c: any) => {
          const authorName = String(c?.author ?? "Mtazamaji");
          const officialFlag = Boolean(c?.isOfficial);
          return {
            id: String(c?.id ?? `${Date.now()}-${Math.random()}`),
            author: authorName,
            text: String(c?.text ?? ""),
            createdAt: String(c?.createdAt ?? ""),
            isOfficial: officialFlag,
            replies: Array.isArray(c?.replies)
              ? c.replies.map((r: any) => {
                  const replyAuthor = String(r?.author ?? "Mtazamaji");
                  return {
                    id: String(r?.id ?? `${Date.now()}-${Math.random()}`),
                    author: replyAuthor,
                    text: String(r?.text ?? ""),
                    createdAt: String(r?.createdAt ?? ""),
                    isOfficial: Boolean(r?.isOfficial),
                  };
                })
              : [],
          };
        })
      : [];

    return {
      views: typeof parsed.views === "number" ? parsed.views : 0,
      likes: typeof parsed.likes === "number" ? parsed.likes : 0,
      likedByMe: Boolean(parsed.likedByMe),
      comments: normalizedComments,
    };
  } catch {
    return { views: 0, likes: 0, likedByMe: false, comments: [] };
  }
}

function saveVideoEngagement(videoId: string, data: VideoEngagement): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(getStorageKey(videoId), JSON.stringify(data));
}

export function incrementVideoView(videoId: string): VideoEngagement {
  const current = getVideoEngagement(videoId);
  if (typeof window === "undefined") return current;

  const sessionKey = `${VIEWED_SESSION_PREFIX}${encodeURIComponent(videoId)}`;
  if (!sessionStorage.getItem(sessionKey)) {
    sessionStorage.setItem(sessionKey, "1");
    const updated: VideoEngagement = {
      ...current,
      views: current.views + 1,
    };
    saveVideoEngagement(videoId, updated);
    return updated;
  }
  return current;
}

export function toggleVideoLike(videoId: string): VideoEngagement {
  const current = getVideoEngagement(videoId);
  const nextLiked = !current.likedByMe;
  const nextLikes = nextLiked
    ? current.likes + 1
    : Math.max(0, current.likes - 1);

  const updated: VideoEngagement = {
    ...current,
    likedByMe: nextLiked,
    likes: nextLikes,
  };
  saveVideoEngagement(videoId, updated);
  return updated;
}

export function addVideoComment(
  videoId: string,
  author: string,
  text: string
): VideoEngagement {
  const cleanText = text.trim();
  if (!cleanText) return getVideoEngagement(videoId);

  const resolved = resolveAuthorAndOfficial(author);
  saveAuthorName(resolved.author);

  const current = getVideoEngagement(videoId);
  const newComment: VideoComment = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    author: resolved.author,
    text: cleanText,
    createdAt: new Date().toLocaleString("sw-TZ"),
    isOfficial: resolved.isOfficial,
    replies: [],
  };

  const updated: VideoEngagement = {
    ...current,
    comments: [newComment, ...current.comments],
  };
  saveVideoEngagement(videoId, updated);
  return updated;
}

export function addCommentReply(
  videoId: string,
  commentId: string,
  author: string,
  text: string
): VideoEngagement {
  const cleanText = text.trim();
  if (!cleanText) return getVideoEngagement(videoId);

  const resolved = resolveAuthorAndOfficial(author);
  saveAuthorName(resolved.author);

  const current = getVideoEngagement(videoId);
  const newReply: CommentReply = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    author: resolved.author,
    text: cleanText,
    createdAt: new Date().toLocaleString("sw-TZ"),
    isOfficial: resolved.isOfficial,
  };

  const updatedComments = current.comments.map((c) =>
    c.id === commentId ? { ...c, replies: [...c.replies, newReply] } : c
  );

  const updated: VideoEngagement = {
    ...current,
    comments: updatedComments,
  };
  saveVideoEngagement(videoId, updated);
  return updated;
}