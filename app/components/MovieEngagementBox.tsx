"use client";

import React, { useEffect, useRef, useState } from "react";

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

function formatCount(num: number): string {
  const n = Math.max(0, Math.floor(num));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

export default function MovieEngagementBox({
  movieId,
  darkMode = true,
  isEn = false,
  isPaid = false,
  isUnlocked = true,
  priceTzs = 1500,
  onPayClick,
  onViewsChange,
}: EngagementProps) {
  const idStr = String(movieId);
  const likedStorageKey = `movie_kitonga_user_liked_v1_${idStr}`;

  const [views, setViews] = useState<number>(0);
  const [likes, setLikes] = useState<number>(0);
  const [liked, setLiked] = useState<boolean>(false);
  const [busyLike, setBusyLike] = useState<boolean>(false);

  const onViewsChangeRef = useRef(onViewsChange);
  onViewsChangeRef.current = onViewsChange;
  const countedViewRef = useRef<string>("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      setLiked(window.localStorage.getItem(likedStorageKey) === "1");
    } catch {}
  }, [likedStorageKey]);

  useEffect(() => {
    if (!idStr) return;
    let active = true;

    (async () => {
      try {
        const shouldCount = countedViewRef.current !== idStr;
        if (shouldCount) {
          countedViewRef.current = idStr;
          const res = await fetch("/api/views", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            cache: "no-store",
            body: JSON.stringify({ movieId: idStr, action: "view" }),
          });
          if (res.ok) {
            const data = (await res.json()) as { views?: number; likes?: number };
            if (!active) return;
            const v = Math.max(0, Math.floor(data.views ?? 0));
            const l = Math.max(0, Math.floor(data.likes ?? 0));
            setViews(v);
            setLikes(l);
            onViewsChangeRef.current?.(v);
            return;
          }
        }

        const res = await fetch(`/api/views?movieId=${encodeURIComponent(idStr)}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as { views?: number; likes?: number };
        if (!active) return;
        const v = Math.max(0, Math.floor(data.views ?? 0));
        const l = Math.max(0, Math.floor(data.likes ?? 0));
        setViews(v);
        setLikes(l);
        onViewsChangeRef.current?.(v);
      } catch {}
    })();

    return () => {
      active = false;
    };
  }, [idStr]);

  const handleToggleLike = async () => {
    if (!idStr || busyLike) return;
    setBusyLike(true);

    const nextLiked = !liked;
    const action = nextLiked ? "like" : "unlike";

    try {
      const res = await fetch("/api/views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ movieId: idStr, action }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { views?: number; likes?: number };
      setLiked(nextLiked);
      if (typeof data.likes === "number") setLikes(Math.max(0, data.likes));
      if (typeof data.views === "number") setViews(Math.max(0, data.views));
      try {
        window.localStorage.setItem(likedStorageKey, nextLiked ? "1" : "0");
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
