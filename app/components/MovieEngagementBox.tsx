"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

type EngagementProps = {
  movieId: string | number;
  title?: string;
  category?: string;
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

type StoredLikes = {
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
  const likeStorageKey = `movie_kitonga_like_v1_${idStr}`;

  const [views, setViews] = useState<number>(1);
  const [likes, setLikes] = useState<number>(Math.max(0, Math.floor(initialLikes)));
  const [liked, setLiked] = useState<boolean>(false);

  const onViewsChangeRef = useRef(onViewsChange);
  onViewsChangeRef.current = onViewsChange;
  const countedIdRef = useRef<string>("");

  const persistLikes = useCallback(
    (nextLikes: number, nextLiked: boolean) => {
      if (typeof window === "undefined") return;
      try {
        localStorage.setItem(
          likeStorageKey,
          JSON.stringify({
            likes: Math.max(0, Math.floor(nextLikes)),
            liked: nextLiked,
          })
        );
      } catch {}
    },
    [likeStorageKey]
  );

  // Pakia likes za mtumiaji huyu tu (views zinatoka server kwa dunia nzima)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const baseL = Math.max(0, Math.floor(initialLikes));
    let savedLikes = baseL;
    let savedLiked = false;

    try {
      const raw = localStorage.getItem(likeStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredLikes>;
        if (typeof parsed.likes === "number" && Number.isFinite(parsed.likes)) {
          savedLikes = Math.max(baseL, Math.floor(parsed.likes));
        }
        savedLiked = Boolean(parsed.liked);
      }
    } catch {}

    setLikes(savedLikes);
    setLiked(savedLiked);
  }, [likeStorageKey, initialLikes]);

  // Anza 1 na upandishe +1 kwa dunia nzima mara moja kwa kila ufunguzi
  useEffect(() => {
    if (!idStr) return;
    if (countedIdRef.current === idStr) return;
    countedIdRef.current = idStr;

    let active = true;

    (async () => {
      try {
        const res = await fetch("/api/views", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ movieId: idStr, delta: 1 }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { views?: number };
        if (!active || typeof data.views !== "number") return;
        const nextViews = Math.max(1, Math.floor(data.views));
        setViews(nextViews);
        onViewsChangeRef.current?.(nextViews);
      } catch {}
    })();

    return () => {
      active = false;
    };
  }, [idStr]);

  // Auto-increment mdogo mdogo (kila dakika 1 akiwa anatazama, kwa dunia nzima)
  useEffect(() => {
    if (!idStr) return;

    const timer = window.setInterval(async () => {
      try {
        const res = await fetch("/api/views", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ movieId: idStr, delta: 1 }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { views?: number };
        if (typeof data.views === "number") {
          const nextViews = Math.max(1, Math.floor(data.views));
          setViews(nextViews);
          onViewsChangeRef.current?.(nextViews);
        }
      } catch {}
    }, 60_000);

    return () => window.clearInterval(timer);
  }, [idStr]);

  const handleToggleLike = () => {
    const nextLiked = !liked;
    const nextLikes = nextLiked ? likes + 1 : Math.max(0, likes - 1);
    setLiked(nextLiked);
    setLikes(nextLikes);
    persistLikes(nextLikes, nextLiked);
  };

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 ${
        darkMode
          ? "border-zinc-800 bg-zinc-950/85 text-zinc-100"
          : "border-[#d8d3c8] bg-[#efede6] text-zinc-900"
      }`}
    >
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
