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

type StatsResponse = {
  views?: number;
  likes?: number;
  displayViews?: number;
  displayLikes?: number;
};

function formatCount(num: number): string {
  const n = Math.max(0, Math.floor(num));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

function getVisitorKey(): string {
  if (typeof window === "undefined") return "ssr";
  const key = "movie_kitonga_visitor_id";
  try {
    let existing = window.localStorage.getItem(key);
    if (!existing) {
      existing =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(key, existing);
    }
    return existing;
  } catch {
    return "anon";
  }
}

export default function MovieEngagementBox({
  movieId,
  initialViews = 1,
  initialLikes = 0,
  darkMode = true,
  isEn = false,
  isPaid = false,
  isUnlocked = true,
  priceTzs = 1500,
  onPayClick,
  onViewsChange,
}: EngagementProps) {
  const idStr = String(movieId).trim();
  const likedKey = `movie_kitonga_liked_${idStr}`;

  const [views, setViews] = useState<number>(Math.max(1, initialViews));
  const [likes, setLikes] = useState<number>(Math.max(0, initialLikes));
  const [liked, setLiked] = useState<boolean>(false);
  const [busyLike, setBusyLike] = useState<boolean>(false);

  const onViewsChangeRef = useRef(onViewsChange);
  onViewsChangeRef.current = onViewsChange;
  const countedRealViewRef = useRef<string>("");

  const applyStats = useCallback((data: StatsResponse) => {
    const nextViews = data.displayViews ?? data.views;
    const nextLikes = data.displayLikes ?? data.likes;
    if (typeof nextViews === "number" && Number.isFinite(nextViews)) {
      const v = Math.max(1, Math.floor(nextViews));
      setViews(v);
      onViewsChangeRef.current?.(v);
    }
    if (typeof nextLikes === "number" && Number.isFinite(nextLikes)) {
      setLikes(Math.max(0, Math.floor(nextLikes)));
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !idStr) return;
    try {
      setLiked(window.localStorage.getItem(likedKey) === "1");
    } catch {}
  }, [idStr, likedKey]);

  // 1. Vuta stats za sasa + hesabu real_view mara moja kwa session/movie
  useEffect(() => {
    if (!idStr) return;
    let active = true;

    const loadAndCount = async () => {
      try {
        const getRes = await fetch(
          `/api/views?movieId=${encodeURIComponent(idStr)}`,
          { cache: "no-store" }
        );
        if (getRes.ok && active) {
          const current = (await getRes.json()) as StatsResponse;
          applyStats(current);
        }

        if (countedRealViewRef.current !== idStr) {
          countedRealViewRef.current = idStr;
          const postRes = await fetch("/api/views", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            cache: "no-store",
            body: JSON.stringify({
              movieId: idStr,
              action: "real_view",
              visitorKey: getVisitorKey(),
            }),
          });
          if (postRes.ok && active) {
            const updated = (await postRes.json()) as StatsResponse;
            applyStats(updated);
          }
        }
      } catch {}
    };

    loadAndCount();
    return () => {
      active = false;
    };
  }, [idStr, applyStats]);

  // 2. Sawazisha stats za wote mara kwa mara (kila sekunde 45)
  useEffect(() => {
    if (!idStr) return;
    let active = true;

    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(
          `/api/views?movieId=${encodeURIComponent(idStr)}`,
          { cache: "no-store" }
        );
        if (!res.ok || !active) return;
        const data = (await res.json()) as StatsResponse;
        applyStats(data);
      } catch {}
    }, 45_000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [idStr, applyStats]);

  const handleToggleLike = async () => {
    if (!idStr || busyLike) return;
    setBusyLike(true);

    const nextLiked = !liked;
    const action = nextLiked ? "real_like" : "real_unlike";

    try {
      const res = await fetch("/api/views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          movieId: idStr,
          action,
          visitorKey: getVisitorKey(),
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as StatsResponse;
      setLiked(nextLiked);
      applyStats(data);
      try {
        window.localStorage.setItem(likedKey, nextLiked ? "1" : "0");
      } catch {}
    } finally {
      setBusyLike(false);
    }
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
          disabled={busyLike}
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
