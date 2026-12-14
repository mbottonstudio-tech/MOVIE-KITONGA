"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export type EngagementStatsSnapshot = {
  views: number;
  likes: number;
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

// Views za kweli tupu (0 mwanzoni). Ukipenda namba ya kuanzia, badilisha hapa.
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

export default function MovieEngagementBox({
  videoId,
  movieTitle,
  language = "sw",
  externalPlayTick = 0,
}: MovieEngagementBoxProps & {
  onStatsChange?: (stats: EngagementStatsSnapshot) => void;
}) {
  const isEn = language === "en";
  const [views, setViews] = useState<number>(0);
  const [likes, setLikes] = useState<number>(0);
  const [liked, setLiked] = useState<boolean>(false);
  const [likeBusy, setLikeBusy] = useState<boolean>(false);

  const lastHandledPlayTickRef = useRef<number>(externalPlayTick);
  const lastViewSentAtRef = useRef<number>(0);
  const onStatsChangeRef = useRef(onStatsChange);
  onStatsChangeRef.current = onStatsChange;

  const publishStats = useCallback(
    (next: EngagementStatsSnapshot) => {
      writeLocalEngagement(videoId, next);
      onStatsChangeRef.current?.(next);
    },
    [videoId]
  );

  // Pakia namba za kweli kutoka server (/api/engagement)
  useEffect(() => {
    let active = true;
    const local = readLocalEngagement(videoId);
    const userLiked = hasLikedLocally(videoId);
    setViews(local.views);
    setLikes(local.likes);
    setLiked(userLiked);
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

        // Chukua namba kubwa kati ya server na local isiyotumwa bado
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

  // Rekodi VIEW ya kweli mtumiaji akianzisha video (kupitia playTick)
  const triggerRealView = useCallback(async () => {
    const now = Date.now();
    // Zuia duplicate view ndani ya sekunde 2 tu
    if (now - lastViewSentAtRef.current < 2000) return;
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
  }, [videoId, publishStats]);

  useEffect(() => {
    if (externalPlayTick > lastHandledPlayTickRef.current) {
      lastHandledPlayTickRef.current = externalPlayTick;
      triggerRealView();
    }
  }, [externalPlayTick, triggerRealView]);

  // Kitufe cha LIKE cha kweli (kama YouTube)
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

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-0.5 min-w-0">
        <p className="text-[11px] font-bold text-amber-400 truncate">
          {movieTitle || (isEn ? "Video Stats" : "Takwimu za Video")}
        </p>
        <p className="text-xs font-extrabold text-zinc-100">
          {formatShortCount(views)} {isEn ? "Real Views" : "Views za Kweli"} ·{" "}
          {formatShortCount(likes)} {isEn ? "Likes" : "Likes"}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={triggerRealView}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-zinc-800 transition cursor-pointer"
        >
          ▶ {isEn ? "Count View" : "Hesabu View"}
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
  );
}
