"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

type EngagementProps = {
  movieId: string | number;
  title?: string;
  category?: string;
  darkMode?: boolean;
  isEn?: boolean;
  isPaid?: boolean;
  isUnlocked?: boolean;
  priceTzs?: number;
  onPayClick?: () => void;
  onViewsChange?: (views: number) => void;
};

type StoredEngagement = {
  views: number;
  likes: number;
  liked: boolean;
};

function getBaseViews(idStr: string, title?: string, category?: string): number {
  const seed = `${idStr}:${title || ""}:${category || ""}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 1_000_000_007;
  }
  return 1200 + (hash % 18500);
}

function formatCount(num: number): string {
  const n = Math.max(0, Math.floor(num));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

export default function MovieEngagementBox({
  movieId,
  title = "",
  category = "",
  darkMode = true,
  isEn = false,
  isPaid = false,
  isUnlocked = true,
  priceTzs = 1500,
  onPayClick,
  onViewsChange,
}: EngagementProps) {
  const idStr = String(movieId);
  const storageKey = `movie_kitonga_engagement_${idStr}`;
  const baseViews = getBaseViews(idStr, title, category);
  const baseLikes = Math.max(45, Math.round(baseViews * 0.14));

  const [extraViews, setExtraViews] = useState(0);
  const [extraLikes, setExtraLikes] = useState(0);
  const [liked, setLiked] = useState(false);

  const onViewsChangeRef = useRef(onViewsChange);
  onViewsChangeRef.current = onViewsChange;

  const countedKeyRef = useRef<string>("");

  const persist = useCallback(
    (nextViews: number, nextLikes: number, nextLiked: boolean) => {
      if (typeof window === "undefined") return;
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            views: Math.max(0, Math.floor(nextViews)),
            likes: Math.max(0, Math.floor(nextLikes)),
            liked: nextLiked,
          })
        );
      } catch {}
    },
    [storageKey]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    let initialExtraViews = 0;
    let initialExtraLikes = 0;
    let initialLiked = false;

    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredEngagement>;
        initialExtraViews =
          typeof parsed.views === "number" && Number.isFinite(parsed.views)
            ? Math.max(0, Math.floor(parsed.views))
            : 0;
        initialExtraLikes =
          typeof parsed.likes === "number" && Number.isFinite(parsed.likes)
            ? Math.max(0, Math.floor(parsed.likes))
            : 0;
        initialLiked = Boolean(parsed.liked);
      }
    } catch {}

    const shouldIncrement = countedKeyRef.current !== storageKey;
    const nextExtraViews = shouldIncrement
      ? initialExtraViews + 1
      : initialExtraViews;

    if (shouldIncrement) {
      countedKeyRef.current = storageKey;
      persist(nextExtraViews, initialExtraLikes, initialLiked);
    }

    setExtraViews(nextExtraViews);
    setExtraLikes(initialExtraLikes);
    setLiked(initialLiked);
    onViewsChangeRef.current?.(baseViews + nextExtraViews);
  }, [storageKey, baseViews, persist]);

  const handleToggleLike = () => {
    const nextLiked = !liked;
    const nextExtraLikes = nextLiked
      ? extraLikes + 1
      : Math.max(0, extraLikes - 1);
    setLiked(nextLiked);
    setExtraLikes(nextExtraLikes);
    persist(extraViews, nextExtraLikes, nextLiked);
  };

  const totalViews = baseViews + extraViews;
  const totalLikes = baseLikes + extraLikes;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 ${
        darkMode
          ? "border-zinc-800 bg-zinc-950/85 text-zinc-100"
          : "border-[#d8d3c8] bg-[#efede6] text-zinc-900"
      }`}
    >
      {/* Kushoto: Views / Watazamaji */}
      <div
        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold ${
          darkMode
            ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
            : "border-amber-600/40 bg-amber-500/15 text-amber-900"
        }`}
      >
        <span aria-hidden="true">👁</span>
        <span>{formatCount(totalViews)}</span>
        <span>{isEn ? "Views" : "Watazamaji"}</span>
      </div>

      {/* Kulia: Like + VIP */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleToggleLike}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
            liked
              ? "border-rose-400 bg-rose-500 text-white"
              : darkMode
              ? "border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
              : "border-rose-600/40 bg-rose-500/15 text-rose-800 hover:bg-rose-500/25"
          }`}
        >
          <span aria-hidden="true">{liked ? "♥" : "♡"}</span>
          <span>Like</span>
          <span>{formatCount(totalLikes)}</span>
        </button>

        {isPaid && !isUnlocked && onPayClick && (
          <button
            type="button"
            onClick={onPayClick}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-black hover:bg-amber-400 transition cursor-pointer"
          >
            <span aria-hidden="true">🔒</span>
            <span>
              {isEn
                ? `Unlock VIP · ${priceTzs.toLocaleString()} TZS`
                : `Fungua VIP · ${priceTzs.toLocaleString()} TZS`}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
