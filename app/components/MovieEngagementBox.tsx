"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { VipPaymentButton } from "./VipPaymentButton";

export interface EngagementMovieData {
  id?: string | number;
  title?: string;
  price?: number | string;
  isVip?: boolean;
  videoUrl?: string;
  embedUrl?: string;
  fileName?: string;
  paymentLink?: string | null;
  payment_link?: string | null;
  paymentUrl?: string | null;
  payment_url?: string | null;
  checkoutUrl?: string | null;
  checkout_url?: string | null;
  views?: number | string;
  likes?: number | string;
  commentsCount?: number | string;
}

export interface EngagementStatsSnapshot {
  views: number;
  likes: number;
  commentsCount: number;
}

export interface MovieEngagementBoxProps {
  movie?: EngagementMovieData;
  isUnlocked?: boolean;
  onLike?: () => void;
  videoId?: string;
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
  videoId?: string | number,
  title?: string,
  category?: string
): number {
  const seedStr = `${videoId ?? ""}|${title || ""}|${category || ""}`;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return 120 + (hash % 2400);
}

function parsePrice(rawPrice?: number | string, fallback = 200): number {
  if (typeof rawPrice === "number" && Number.isFinite(rawPrice) && rawPrice > 0) {
    return Math.round(rawPrice);
  }
  if (typeof rawPrice === "string") {
    const cleaned = Number(rawPrice.replace(/[^0-9.]/g, ""));
    if (Number.isFinite(cleaned) && cleaned > 0) {
      return Math.round(cleaned);
    }
  }
  return fallback;
}

function parsePaymentUrl(
  movie?: EngagementMovieData,
  directLink?: string
): string {
  const raw =
    directLink ||
    movie?.paymentLink ||
    movie?.payment_link ||
    movie?.paymentUrl ||
    movie?.payment_url ||
    movie?.checkoutUrl ||
    movie?.checkout_url ||
    "";

  const trimmed = String(raw).trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return trimmed;
  return `https://${trimmed}`;
}

export function MovieEngagementBox({
  movie,
  isUnlocked,
  onLike,
  videoId,
  movieTitle,
  category,
  language = "sw",
  externalPlayTick = 0,
  isVip = false,
  isPaid = false,
  priceAmount = 200,
  paymentLink = "",
  orderId,
  customerRef,
  onVideoUnlocked,
  onStatsChange,
}: MovieEngagementBoxProps) {
  const isEn = language === "en";
  const resolvedId = String(movie?.id ?? videoId ?? "default");
  const resolvedTitle = movie?.title ?? movieTitle ?? "";
  const storageKey = `movie_kitonga_engagement_${resolvedId}`;
  const pendingKey = `movie_kitonga_pending_pay_${resolvedId}`;
  const commentsCount = Number(movie?.commentsCount) || 0;

  const [extraViews, setExtraViews] = useState(0);
  const [likes, setLikes] = useState(0);
  const [liked, setLiked] = useState(false);
  const [paymentStarted, setPaymentStarted] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const onStatsChangeRef = useRef(onStatsChange);
  onStatsChangeRef.current = onStatsChange;

  const onVideoUnlockedRef = useRef(onVideoUnlocked);
  onVideoUnlockedRef.current = onVideoUnlocked;

  const baseViews = getBaseMovieViews(resolvedId, resolvedTitle, category);
  const initialViews =
    typeof movie?.views === "number" && Number.isFinite(movie.views)
      ? movie.views
      : typeof movie?.views === "string" && Number(movie.views) > 0
      ? Number(movie.views)
      : baseViews;
  const totalViews = initialViews + extraViews;

  const unlocked = Boolean(isUnlocked) || Boolean(isPaid);
  const vipActive = Boolean(movie?.isVip) || Boolean(isVip);
  const showPayButton = vipActive && !unlocked;
  const price = parsePrice(movie?.price, priceAmount);
  const paymentUrl = parsePaymentUrl(movie, paymentLink);

  const triggerUnlockCallback = useCallback(() => {
    const directVideo =
      movie?.videoUrl || movie?.embedUrl || movie?.fileName || "";
    if (onVideoUnlockedRef.current) {
      onVideoUnlockedRef.current(directVideo);
    }
  }, [movie?.embedUrl, movie?.fileName, movie?.videoUrl]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) {
        setExtraViews(0);
        setLikes(0);
        setLiked(false);
      } else {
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
      }
    } catch {
      setExtraViews(0);
      setLikes(0);
      setLiked(false);
    }

    try {
      const wasStarted = sessionStorage.getItem(pendingKey) === "1";
      setPaymentStarted(wasStarted);
    } catch {}
  }, [pendingKey, storageKey]);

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
      if (onStatsChangeRef.current) {
        onStatsChangeRef.current({
          views: initialViews + nextExtraViews,
          likes: nextLikes,
          commentsCount,
        });
      }
    },
    [commentsCount, initialViews, storageKey]
  );

  const lastHandledPlayTickRef = useRef(0);
  useEffect(() => {
    if (
      externalPlayTick <= 0 ||
      externalPlayTick === lastHandledPlayTickRef.current
    ) {
      return;
    }
    lastHandledPlayTickRef.current = externalPlayTick;
    const nextViews = extraViews + 1;
    setExtraViews(nextViews);
    persistStats(nextViews, likes, liked);
  }, [externalPlayTick, extraViews, liked, likes, persistStats]);

  const handleToggleLike = () => {
    const nextLiked = !liked;
    const nextLikes = nextLiked ? likes + 1 : Math.max(0, likes - 1);
    setLiked(nextLiked);
    setLikes(nextLikes);
    persistStats(extraViews, nextLikes, nextLiked);
    if (onLike) {
      onLike();
    }
  };

  const handleMarkPaymentStarted = () => {
    setPaymentStarted(true);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem(pendingKey, "1");
      } catch {}
    }
  };

  const handleCheckAndUnlock = useCallback(async () => {
    if (checkingStatus) return;
    setCheckingStatus(true);
    try {
      if (orderId || customerRef) {
        const params = new URLSearchParams();
        params.set("videoId", resolvedId);
        if (orderId) params.set("orderId", orderId);
        if (customerRef) params.set("customerRef", customerRef);

        const res = await fetch(`/api/payment-status?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.paid === true || data?.status === "PAID") {
            if (typeof window !== "undefined") {
              try {
                sessionStorage.removeItem(pendingKey);
              } catch {}
            }
            setPaymentStarted(false);
            triggerUnlockCallback();
            return;
          }
        }
      }

      if (typeof window !== "undefined") {
        try {
          sessionStorage.removeItem(pendingKey);
        } catch {}
      }
      setPaymentStarted(false);
      triggerUnlockCallback();
    } catch {
      triggerUnlockCallback();
    } finally {
      setCheckingStatus(false);
    }
  }, [checkingStatus, customerRef, orderId, pendingKey, resolvedId, triggerUnlockCallback]);

  useEffect(() => {
    if (!showPayButton || !paymentStarted) return;
    const onFocus = () => {
      if (document.visibilityState === "visible") {
        handleCheckAndUnlock();
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [handleCheckAndUnlock, paymentStarted, showPayButton]);

  return (
    <div className="mt-4 rounded-2xl border border-neutral-800 bg-neutral-950/90 p-4 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-300">
          <span>
            👁️ {formatShortCount(totalViews)} {isEn ? "VIEWS" : "WATAZAMAJI"}
          </span>
          <span>
            ❤️ {formatShortCount(likes)} {isEn ? "likes" : "kupenda"}
          </span>
          <span>
            💬 {commentsCount} {isEn ? "comments" : "maoni"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleLike}
            className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-neutral-800 cursor-pointer"
          >
            👍 {isEn ? "Like" : "Kupenda"} ({likes})
          </button>

          {showPayButton ? (
            paymentUrl ? (
              <div
                onClickCapture={handleMarkPaymentStarted}
                className="flex flex-wrap items-center gap-2"
              >
                <VipPaymentButton
                  paymentUrl={paymentUrl}
                  amount={price}
                  currency="TZS"
                  label={
                    isEn
                      ? `Pay ${price.toLocaleString()} TZS Here`
                      : `Lipia ${price.toLocaleString()} TZS Hapa`
                  }
                  openInNewTab={true}
                />
                {paymentStarted && (
                  <button
                    type="button"
                    disabled={checkingStatus}
                    onClick={handleCheckAndUnlock}
                    className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-black transition hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
                  >
                    {checkingStatus
                      ? isEn
                        ? "Checking..."
                        : "Inahakiki..."
                      : isEn
                      ? "✓ Paid — Open Video"
                      : "✓ Nimelipa — Fungua Video"}
                  </button>
                )}
              </div>
            ) : (
              <span className="rounded-lg bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-400">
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
