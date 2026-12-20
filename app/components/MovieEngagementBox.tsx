"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

type EngagementProps = {
  movieId: string | number;
  initialViews?: number;
  initialLikes?: number;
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

function formatCount(num: number): string {
  const n = Math.max(0, Math.floor(num));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

export default function MovieEngagementBox({
  movieId,
  initialViews = 0,
  initialLikes = 0,
  darkMode = true,
  isEn = false,
  isPaid = false,
  isUnlocked = true,
  priceTzs = 1500,
  onPayClick,
  onViewsChange,
}: EngagementProps) {
  const idStr = String(movieId);
  const storageKey = `movie_kitonga_engagement_v2_${idStr}`;

  const [views, setViews] = useState(Math.max(0, Math.floor(initialViews)));
  const [likes, setLikes] = useState(Math.max(0, Math.floor(initialLikes)));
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

    const baseV = Math.max(0, Math.floor(initialViews));
    const baseL = Math.max(0, Math.floor(initialLikes));

    let savedViews = baseV;
    let savedLikes = baseL;
    let savedLiked = false;

    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredEngagement>;
        if (typeof parsed.views === "number" && Number.isFinite(parsed.views)) {
          savedViews = Math.max(baseV, Math.floor(parsed.views));
        }
        if (typeof parsed.likes === "number" && Number.isFinite(parsed.likes)) {
          savedLikes = Math.max(baseL, Math.floor(parsed.likes));
        }
        savedLiked = Boolean(parsed.liked);
      }
    } catch {}

    const shouldIncrement = countedKeyRef.current !== storageKey;
    const nextViews = shouldIncrement ? savedViews + 1 : savedViews;

    if (shouldIncrement) {
      countedKeyRef.current = storageKey;
      persist(nextViews, savedLikes, savedLiked);
    }

    setViews(nextViews);
    setLikes(savedLikes);
    setLiked(savedLiked);
    onViewsChangeRef.current?.(nextViews);
  }, [storageKey, initialViews, initialLikes, persist]);

  const handleToggleLike = () => {
    const nextLiked = !liked;
    const nextLikes = nextLiked ? likes + 1 : Math.max(0, likes - 1);
    setLiked(nextLiked);
    setLikes(nextLikes);
    persist(views, nextLikes, nextLiked);
  };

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
            ? "border-amber-400/50 bg-amber-500/20 text-amber-300"
            : "border-amber-600/50 bg-amber-500/20 text-amber-950"
        }`}
      >
        <span aria-hidden="true">👁</span>
        <span>{formatCount(views)}</span>
        <span>{isEn ? "Views" : "Watazamaji"}</span>
      </div>

      {/* Kulia: Like + VIP */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleToggleLike}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
            liked
              ? "border-rose-400 bg-rose-500 text-white shadow-sm shadow-rose-500/30"
              : darkMode
              ? "border-rose-500/50 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
              : "border-rose-600/50 bg-rose-500/15 text-rose-900 hover:bg-rose-500/25"
          }`}
        >
          <span aria-hidden="true">{liked ? "♥" : "♡"}</span>
          <span>Like</span>
          <span>{formatCount(likes)}</span>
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
