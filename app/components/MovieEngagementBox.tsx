"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export type EngagementStatsSnapshot = {
  views: number;
  likes: number;
};

export type VideoCommentItem = {
  id: string;
  author: string;
  text: string;
  createdAt: number;
};

type MovieEngagementBoxProps = {
  videoId: string;
  movieTitle?: string;
  category?: string;
  description?: string;
  language?: "sw" | "en";
  externalPlayTick?: number;
  isVip?: boolean;
  isPaid?: boolean;
  priceAmount?: number;
  paymentLink?: string;
  previewUrl?: string;
  orderId?: string;
  customerRef?: string;
  onVideoUnlocked?: (unlockedUrl: string) => void;
  onStatsChange?: (stats: EngagementStatsSnapshot) => void;
};

export function getBaseMovieViews(
  _idStr?: string,
  _title?: string,
  _category?: string
): number {
  return 0;
}

export function formatShortCount(count: number): string {
  const safe = Math.max(0, Math.floor(Number(count) || 0));
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (safe >= 1_000) {
    return `${(safe / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(safe);
}

const ENGAGEMENT_PREFIX = "movie_kitonga_engagement_";
const LIKED_STORAGE_KEY = "movie_kitonga_liked_videos_v1";
const COMMENTS_PREFIX = "movie_kitonga_comments_v1_";

function readLocalEngagement(videoId: string): EngagementStatsSnapshot {
  if (typeof window === "undefined") return { views: 0, likes: 0 };
  try {
    const raw = localStorage.getItem(`${ENGAGEMENT_PREFIX}${videoId}`);
    if (!raw) return { views: 0, likes: 0 };
    const parsed = JSON.parse(raw);
    return {
      views: Math.max(0, Math.floor(Number(parsed?.views) || 0)),
      likes: Math.max(0, Math.floor(Number(parsed?.likes) || 0)),
    };
  } catch {
    return { views: 0, likes: 0 };
  }
}

function writeLocalEngagement(videoId: string, stats: EngagementStatsSnapshot) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      `${ENGAGEMENT_PREFIX}${videoId}`,
      JSON.stringify({
        views: Math.max(0, Math.floor(stats.views)),
        likes: Math.max(0, Math.floor(stats.likes)),
      })
    );
  } catch {}
}

function hasLikedLocally(videoId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(LIKED_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) && list.map(String).includes(String(videoId));
  } catch {
    return false;
  }
}

function setLikedLocally(videoId: string, liked: boolean) {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(LIKED_STORAGE_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const set = new Set(Array.isArray(list) ? list.map(String) : []);
    if (liked) {
      set.add(String(videoId));
    } else {
      set.delete(String(videoId));
    }
    localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch {}
}

function readLocalComments(videoId: string): VideoCommentItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`${COMMENTS_PREFIX}${videoId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalComments(videoId: string, list: VideoCommentItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      `${COMMENTS_PREFIX}${videoId}`,
      JSON.stringify(list.slice(0, 100))
    );
  } catch {}
}

function formatCommentTime(ts: number, isEn: boolean): string {
  const diffSec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return isEn ? "Just now" : "Sasa hivi";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return isEn ? `${diffMin}m ago` : `Dakika ${diffMin} zilizopita`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return isEn ? `${diffHr}h ago` : `Saa ${diffHr} zilizopita`;
  }
  const diffDay = Math.floor(diffHr / 24);
  return isEn ? `${diffDay}d ago` : `Siku ${diffDay} zilizopita`;
}

export default function MovieEngagementBox({
  videoId,
  movieTitle,
  language = "sw",
  externalPlayTick = 0,
  onStatsChange,
}: MovieEngagementBoxProps) {
  const isEn = language === "en";
  const [views, setViews] = useState<number>(0);
  const [likes, setLikes] = useState<number>(0);
  const [liked, setLiked] = useState<boolean>(false);
  const [likeBusy, setLikeBusy] = useState<boolean>(false);

  const [comments, setComments] = useState<VideoCommentItem[]>([]);
  const [authorName, setAuthorName] = useState<string>("");
  const [commentText, setCommentText] = useState<string>("");
  const [commentError, setCommentError] = useState<string>("");

  const lastHandledPlayTickRef = useRef<number>(externalPlayTick);
  const lastViewSentAtRef = useRef<number>(0);
  const autoViewedVideoRef = useRef<string>("");
  const onStatsChangeRef = useRef(onStatsChange);
  onStatsChangeRef.current = onStatsChange;

  const publishStats = useCallback(
    (next: EngagementStatsSnapshot) => {
      writeLocalEngagement(videoId, next);
      onStatsChangeRef.current?.(next);
    },
    [videoId]
  );

  const triggerRealView = useCallback(
    async (force = false) => {
      const now = Date.now();
      if (!force && now - lastViewSentAtRef.current < 2500) return;
      lastViewSentAtRef.current = now;

      setViews((prevViews) => {
        const nextViews = prevViews + 1;
        setLikes((currentLikes) => {
          publishStats({ views: nextViews, likes: currentLikes });
          return currentLikes;
        });
        return nextViews;
      });

      try {
        const res = await fetch("/api/engagement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoId,
            action: "VIEW",
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const confirmedViews = Math.max(
            0,
            Math.floor(Number(data?.views) || 0)
          );
          const confirmedLikes = Math.max(
            0,
            Math.floor(Number(data?.likes) || 0)
          );
          setViews((prev) => {
            const finalViews = Math.max(prev, confirmedViews);
            setLikes((prevL) => {
              const finalLikes = Math.max(prevL, confirmedLikes);
              publishStats({ views: finalViews, likes: finalLikes });
              return finalLikes;
            });
            return finalViews;
          });
        }
      } catch {}
    },
    [videoId, publishStats]
  );

  useEffect(() => {
    let active = true;
    const local = readLocalEngagement(videoId);
    const userLiked = hasLikedLocally(videoId);
    const savedComments = readLocalComments(videoId);

    setViews(local.views);
    setLikes(local.likes);
    setLiked(userLiked);
    setComments(savedComments);
    publishStats(local);

    (async () => {
      try {
        const res = await fetch(
          `/api/engagement?videoId=${encodeURIComponent(videoId)}`,
          { cache: "no-store" }
        );
        if (!res.ok || !active) return;
        const data = await res.json();
        const serverViews = Math.max(0, Math.floor(Number(data?.views) || 0));
        const serverLikes = Math.max(0, Math.floor(Number(data?.likes) || 0));

        const merged: EngagementStatsSnapshot = {
          views: Math.max(serverViews, local.views),
          likes: Math.max(serverLikes, local.likes),
        };
        if (active) {
          setViews(merged.views);
          setLikes(merged.likes);
          publishStats(merged);
        }
      } catch {}
    })();

    return () => {
      active = false;
    };
  }, [videoId, publishStats]);

  // Auto View kila filamu inapofunguliwa au kuchezwa mara ya kwanza kwenye session
  useEffect(() => {
    if (!videoId) return;
    const tickChanged = externalPlayTick > lastHandledPlayTickRef.current;
    if (tickChanged) {
      lastHandledPlayTickRef.current = externalPlayTick;
    }

    const sessionKey = `${videoId}::${externalPlayTick}`;
    if (autoViewedVideoRef.current !== sessionKey) {
      autoViewedVideoRef.current = sessionKey;
      const timer = window.setTimeout(() => {
        triggerRealView(false);
      }, 600);
      return () => window.clearTimeout(timer);
    }
  }, [videoId, externalPlayTick, triggerRealView]);

  const handleToggleLike = async () => {
    if (likeBusy) return;
    setLikeBusy(true);

    const nextLiked = !liked;
    const delta = nextLiked ? 1 : -1;
    setLiked(nextLiked);
    setLikedLocally(videoId, nextLiked);

    setLikes((prevLikes) => {
      const nextLikes = Math.max(0, prevLikes + delta);
      setViews((currentViews) => {
        publishStats({ views: currentViews, likes: nextLikes });
        return currentViews;
      });
      return nextLikes;
    });

    try {
      const res = await fetch("/api/engagement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId,
          action: "LIKE",
          delta,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const confirmedLikes = Math.max(
          0,
          Math.floor(Number(data?.likes) || 0)
        );
        const confirmedViews = Math.max(
          0,
          Math.floor(Number(data?.views) || 0)
        );
        setLikes(confirmedLikes);
        setViews((prevV) => {
          const finalViews = Math.max(prevV, confirmedViews);
          publishStats({ views: finalViews, likes: confirmedLikes });
          return finalViews;
        });
      }
    } catch {
    } finally {
      setLikeBusy(false);
    }
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = commentText.trim();
    if (!cleanText) {
      setCommentError(
        isEn
          ? "Please write a comment before posting."
          : "Tafadhali andika maoni kabla ya kutuma."
      );
      return;
    }

    const cleanAuthor =
      authorName.trim() || (isEn ? "Viewer" : "Mtazamaji");

    const newItem: VideoCommentItem = {
      id: `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      author: cleanAuthor,
      text: cleanText,
      createdAt: Date.now(),
    };

    const nextList = [newItem, ...comments];
    setComments(nextList);
    writeLocalComments(videoId, nextList);
    setCommentText("");
    setCommentError("");
  };

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/85 p-3.5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <p className="text-[11px] font-bold text-amber-400 truncate">
            {movieTitle || (isEn ? "Video Stats" : "Takwimu za Video")}
          </p>
          <p className="text-xs font-extrabold text-zinc-100">
            {formatShortCount(views)}{" "}
            {isEn ? "Auto Views" : "Views (Auto)"} · {formatShortCount(likes)}{" "}
            {isEn ? "Likes" : "Likes"} · {comments.length}{" "}
            {isEn ? "Comments" : "Maoni"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => triggerRealView(true)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-zinc-800 transition cursor-pointer"
          >
            ▶ {isEn ? "+1 View" : "+1 View"}
          </button>

          <button
            type="button"
            onClick={handleToggleLike}
            disabled={likeBusy}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              liked
                ? "bg-rose-500 text-white hover:bg-rose-400"
                : "bg-amber-500 text-black hover:bg-amber-400"
            }`}
          >
            {liked ? "♥" : "♡"} {formatShortCount(likes)}{" "}
            {isEn ? "Like" : "Like"}
          </button>
        </div>
      </div>

      <div className="border-t border-zinc-800/80 pt-3 space-y-3">
        <h3 className="text-xs font-extrabold text-amber-400">
          💬 {isEn ? "Comments" : "Maoni ya Watazamaji"} ({comments.length})
        </h3>

        <form onSubmit={handleAddComment} className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder={
                isEn
                  ? "Your name (optional)"
                  : "Jina lako (hiari)"
              }
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
            <input
              type="text"
              value={commentText}
              onChange={(e) => {
                setCommentText(e.target.value);
                if (commentError) setCommentError("");
              }}
              placeholder={
                isEn
                  ? "Write your comment on this movie..."
                  : "Andika maoni yako kuhusu filamu hii..."
              }
              className="sm:col-span-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          {commentError && (
            <p className="text-[11px] font-semibold text-rose-400">
              {commentError}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-extrabold text-black hover:bg-amber-400 transition cursor-pointer"
            >
              {isEn ? "Post Comment" : "Tuma Maoni"}
            </button>
          </div>
        </form>

        {comments.length === 0 ? (
          <p className="text-[11px] text-zinc-400">
            {isEn
              ? "No comments yet. Be the first to share your thoughts!"
              : "Bado hakuna maoni. Kuwa wa kwanza kutoa maoni yako!"}
          </p>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {comments.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-zinc-800/90 bg-zinc-900/75 p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-extrabold text-amber-300">
                    {item.author}
                  </span>
                  <span className="text-zinc-500">
                    {formatCommentTime(item.createdAt, isEn)}
                  </span>
                </div>
                <p className="text-xs text-zinc-200 break-words">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
