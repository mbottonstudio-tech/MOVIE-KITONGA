"use client";

import React, { useCallback, useEffect, useState } from "react";
import { VipPaymentButton } from "@/components/VipPaymentButton";

export interface EngagementStatsSnapshot {
  views: number;
  likes: number;
  commentsCount: number;
}

export function formatShortCount(value: number): string {
  const num = Number(value) || 0;
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (num >= 1_000) {
    return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(Math.max(0, Math.floor(num)));
}

export function getBaseMovieViews(
  videoId: string,
  title?: string,
  category?: string
): number {
  const seedStr = `${videoId}|${title || ""}|${category || ""}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return 120 + (hash % 2400);
}

interface MovieEngagementBoxProps {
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
}

function resolvePaymentHref(raw?: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function MovieEngagementBox({
  videoId,
  movieTitle,
  category,
  language = "sw",
  externalPlayTick = 0,
  isVip = false,
  isPaid = false,
  priceAmount = 200,
  paymentLink = "",
  onStatsChange,
}: MovieEngagementBoxProps) {
  const isEn = language === "en";
  const storageKey = `movie_kitonga_engagement_${videoId}`;

  const [extraViews, setExtraViews] = useState(0);
  const [likes, setLikes] = useState(0);
  const [liked, setLiked] = useState(false);

  const baseViews = getBaseMovieViews(videoId, movieTitle, category);
  const totalViews = baseViews + extraViews;
  const paymentHref = resolvePaymentHref(paymentLink);
  const showPayButton = Boolean(isVip) && !isPaid;
  const cleanPrice =
    typeof priceAmount === "number" && Number.isFinite(priceAmount) && priceAmount > 0
      ? Math.round(priceAmount)
      : 200;

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) {
        setExtraViews(0);
        setLikes(0);
        setLiked(false);
        return;
      }
      const parsed = JSON.parse(raw);
      const savedExtra =
        typeof parsed?.views === "number" && Number.isFinite(parsed.views)
          ? Math.max(0, Math.floor(parsed.views))
          : 0;
      const savedLikes =
        typeof parsed?.likes === "number" && Number.isFinite(parsed.likes)
          ? Math.max(0, Math.floor(parsed.likes))
          : 0;
      setExtraViews(savedExtra > 5000 ? savedExtra % 500 : savedExtra);
      setLikes(savedLikes);
      setLiked(Boolean(parsed?.liked));
    } catch {
      setExtraViews(0);
      setLikes(0);
      setLiked(false);
    }
  }, [storageKey]);

  const persistStats = useCallback(
    (nextExtraViews: number, nextLikes: number, nextLiked: boolean) => {
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(
            storageKey,
            JSON.stringify({
              views: nextExtraViews,
              likes: nextLikes,
              liked: nextLiked,
            })
          );
        } catch {}
      }
      if (onStatsChange) {
        onStatsChange({
          views: baseViews + nextExtraViews,
          likes: nextLikes,
          commentsCount: 0,
        });
      }
    },
    [baseViews, onStatsChange, storageKey]
  );

  useEffect(() => {
    if (externalPlayTick <= 0) return;
    setExtraViews((prev) => {
      const next = prev + 1;
      persistStats(next, likes, liked);
      return next;
    });
  }, [externalPlayTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleToggleLike = () => {
    const nextLiked = !liked;
    const nextLikes = nextLiked ? likes + 1 : Math.max(0, likes - 1);
    setLiked(nextLiked);
    setLikes(nextLikes);
    persistStats(extraViews, nextLikes, nextLiked);
  };

  return (
    <div className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-3.5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
          <span>
            👁️ {formatShortCount(totalViews)} {isEn ? "VIEWS" : "WATAZAMAJI"}
          </span>
          <span>
            ❤️ {formatShortCount(likes)} {isEn ? "likes" : "kupenda"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleLike}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              liked
                ? "border-rose-500/60 bg-rose-500/20 text-rose-200"
                : "border-zinc-700 bg-zinc-900 text-white hover:bg-zinc-800"
            }`}
          >
            {liked ? "❤️" : "👍"} {isEn ? "Like" : "Kupenda"} ({likes})
          </button>

          {showPayButton ? (
            paymentHref ? (
              <VipPaymentButton
                paymentUrl={paymentHref}
                amount={cleanPrice}
                currency="TZS"
                label={
                  isEn
                    ? `Pay ${cleanPrice.toLocaleString()} TZS Here`
                    : `Lipia ${cleanPrice.toLocaleString()} TZS Hapa`
                }
                openInNewTab={true}
              />
            ) : (
              <span className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-400">
                {isEn ? "Payment link unavailable" : "Link ya malipo haipo"}
              </span>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default MovieEngagementBox;
