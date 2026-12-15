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

export function getBaseMovieViews(
  idStr?: string,
  title?: string,
  category?: string
): number {
  const seedSource = `${idStr || ""}|${title || ""}|${category || ""}`;
  let hash = 0;
  for (let i = 0; i < seedSource.length; i += 1) {
    hash = (hash * 31 + seedSource.charCodeAt(i)) % 100000;
  }
  return 12 + (hash % 48);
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

type StoredEngagement = {
  views: number;
  likes: number;
};

function readLocalEngagement(
  videoId: string,
  fallbackViews: number
): StoredEngagement {
  if (typeof window === "undefined" || !videoId) {
    return { views: fallbackViews, likes: 0 };
  }
  try {
    const raw = localStorage.getItem(`${ENGAGEMENT_PREFIX}${videoId}`);
    if (!raw) return { views: fallbackViews, likes: 0 };
    const parsed = JSON.parse(raw);
    const savedViews = Math.max(0, Math.floor(Number(parsed?.views) || 0));
    return {
      views: Math.max(fallbackViews, savedViews),
      likes: Math.max(0, Math.floor(Number(parsed?.likes) || 0)),
    };
  } catch {
    return { views: fallbackViews, likes: 0 };
  }
}

function writeLocalEngagement(videoId: string, data: StoredEngagement) {
  if (typeof window === "undefined" || !videoId) return;
  try {
    localStorage.setItem(
      `${ENGAGEMENT_PREFIX}${videoId}`,
      JSON.stringify({
        views: Math.max(0, Math.floor(data.views)),
        likes: Math.max(0, Math.floor(data.likes)),
      })
    );
  } catch {}
}

export default function MovieEngagementBox({
  videoId,
  movieTitle,
  category,
  language = "sw",
  externalPlayTick = 0,
  onStatsChange,
}: MovieEngagementBoxProps) {
  const isEn = language === "en";
  const baseViews = getBaseMovieViews(videoId, movieTitle, category);

  const initialStored =
    typeof window !== "undefined" && videoId
      ? readLocalEngagement(videoId, baseViews)
      : { views: baseViews, likes: 0 };

  const [views, setViews] = useState<number>(initialStored.views);
  const [likes, setLikes] = useState<number>(initialStored.likes);
  const [userLiked, setUserLiked] = useState<boolean>(false);

  const viewsRef = useRef<number>(views);
  const likesRef = useRef<number>(likes);
  viewsRef.current = views;
  likesRef.current = likes;

  const lastHandledTickRef = useRef<number>(externalPlayTick);
  const lastHandledVideoRef = useRef<string>(videoId);
  const onStatsChangeRef = useRef(onStatsChange);
  onStatsChangeRef.current = onStatsChange;

  const publishStats = useCallback(
    (nextViews: number, nextLikes: number) => {
      const safeViews = Math.max(baseViews, Math.floor(nextViews));
      const safeLikes = Math.max(0, Math.floor(nextLikes));
      writeLocalEngagement(videoId, { views: safeViews, likes: safeLikes });
      onStatsChangeRef.current?.({ views: safeViews, likes: safeLikes });
    },
    [videoId, baseViews]
  );

  // Hutuma matukio halisi ya watumiaji (Play / Like) kwa admin (/api/engagement)
  const sendAdminEvent = useCallback(
    async (
      eventType: "VIEW" | "LIKE",
      currentViews: number,
      currentLikes: number
    ) => {
      if (!videoId) return;
      try {
        await fetch("/api/engagement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoId,
            action: eventType,
            type: eventType.toLowerCase(),
            views: currentViews,
            likes: currentLikes,
            authentic: true,
          }),
        });
      } catch {}
    },
    [videoId]
  );

  useEffect(() => {
    if (!videoId) return;
    let active = true;
    const local = readLocalEngagement(videoId, baseViews);
    setViews(local.views);
    setLikes(local.likes);
    setUserLiked(false);
    lastHandledVideoRef.current = videoId;
    lastHandledTickRef.current = externalPlayTick;
    publishStats(local.views, local.likes);

    (async () => {
      try {
        const res = await fetch(
          `/api/engagement?videoId=${encodeURIComponent(videoId)}`,
          { cache: "no-store" }
        );
        if (!res.ok || !active) return;
        const data = await res.json();
        const record = data?.records?.[videoId] || data?.record || data || {};
        const serverViews = Math.max(
          0,
          Math.floor(Number(record?.views) || 0)
        );
        const serverLikes = Math.max(
          0,
          Math.floor(Number(record?.likes) || 0)
        );
        const currentLocal = readLocalEngagement(videoId, baseViews);
        const mergedViews = Math.max(
          baseViews,
          serverViews,
          currentLocal.views
        );
        const mergedLikes = Math.max(serverLikes, currentLocal.likes);

        if (active) {
          setViews(mergedViews);
          setLikes(mergedLikes);
          publishStats(mergedViews, mergedLikes);
        }
      } catch {}
    })();

    return () => {
      active = false;
    };
  }, [videoId, baseViews, publishStats]);

  // Mtu anapobofya Play / kuchagua movie mpya (+1 view ya ukweli na hutumwa kwa admin)
  useEffect(() => {
    if (!videoId) return;
    const videoChanged = lastHandledVideoRef.current !== videoId;
    const tickIncreased = externalPlayTick > lastHandledTickRef.current;

    if (videoChanged) {
      lastHandledVideoRef.current = videoId;
      lastHandledTickRef.current = externalPlayTick;
      return;
    }

    if (tickIncreased) {
      lastHandledTickRef.current = externalPlayTick;
      const nextViews = viewsRef.current + 1;
      const currentLikes = likesRef.current;
      setViews(nextViews);
      publishStats(nextViews, currentLikes);
      sendAdminEvent("VIEW", nextViews, currentLikes);
    }
  }, [videoId, externalPlayTick, publishStats, sendAdminEvent]);

  // Views zitembee taratibu kila sekunde 30 (ndani ya kifaa/display pekee)
  useEffect(() => {
    if (!videoId) return;
    const viewTimer = window.setInterval(() => {
      const nextViews = viewsRef.current + 1;
      setViews(nextViews);
      publishStats(nextViews, likesRef.current);
    }, 30000);

    return () => window.clearInterval(viewTimer);
  }, [videoId, publishStats]);

  // Like ziongezeke taratibu kila sekunde 45
  useEffect(() => {
    if (!videoId) return;
    const likeTimer = window.setInterval(() => {
      const nextLikes = likesRef.current + 1;
      setLikes(nextLikes);
      publishStats(viewsRef.current, nextLikes);
    }, 45000);

    return () => window.clearInterval(likeTimer);
  }, [videoId, publishStats]);

  const handleUserLikeClick = () => {
    if (!videoId) return;
    const nextLikedState = !userLiked;
    const nextLikes = nextLikedState
      ? likesRef.current + 1
      : Math.max(0, likesRef.current - 1);

    setUserLiked(nextLikedState);
    setLikes(nextLikes);
    publishStats(viewsRef.current, nextLikes);

    if (nextLikedState) {
      sendAdminEvent("LIKE", viewsRef.current, nextLikes);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 px-3.5 py-2.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-4 min-w-0">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-zinc-100">
            {formatShortCount(views)} {isEn ? "Views" : "Watazamaji"}
          </p>
        </div>

        <div className="min-w-0">
          <p className="text-xs font-extrabold text-amber-400">
            {formatShortCount(likes)} {isEn ? "Likes" : "Likes"}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleUserLikeClick}
        className={`rounded-lg border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer shrink-0 ${
          userLiked
            ? "border-amber-400 bg-amber-500 text-black"
            : "border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-amber-500/60"
        }`}
      >
        {userLiked ? "♥ Liked" : "♡ Like"}
      </button>
    </div>
  );
}
