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
  createdAt?: string | number;
  created_at?: string | number;
  publishedAt?: string | number;
  published_at?: string | number;
}

export interface EngagementStatsSnapshot {
  views: number;
  likes: number;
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
  targetFirstHourViews?: number;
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

function parseTimestampMs(raw?: string | number): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return raw < 1e12 ? raw * 1000 : raw;
  }
  if (typeof raw === "string" && raw.trim()) {
    const asNum = Number(raw);
    if (Number.isFinite(asNum) && asNum > 0) {
      return asNum < 1e12 ? asNum * 1000 : asNum;
    }
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return null;
}

/**
 * Huanza na 0 na kuongezeka taratibu hadi ~300 ndani ya saa 1 (dakika 60),
 * kisha huendelea tu bila kikomo baada ya saa 1.
 */
export function getEndlessViewsForAge(
  ageMs: number,
  targetFirstHour = 300
): number {
  if (!Number.isFinite(ageMs) || ageMs <= 0) {
    return 0;
  }

  const elapsedMinutes = ageMs / 60_000;

  if (elapsedMinutes <= 60) {
    const progress = elapsedMinutes / 60;
    return Math.round(targetFirstHour * progress);
  }

  const extraMinutes = elapsedMinutes - 60;
  const continuousGrowth = Math.round(extraMinutes * 0.45);
  return targetFirstHour + continuousGrowth;
}

/**
 * Likes zinapishana na views: zinabaki chini sana ya views
 * (takriban 5% ya views pamoja na mibofyo ya mtumiaji).
 */
export function getStaggeredLikes(
  views: number,
  userLikeDelta: number,
  seedKey: string
): number {
  if (views <= 0) {
    return Math.max(0, userLikeDelta);
  }

  let hash = 0;
  for (let i = 0; i < seedKey.length; i++) {
    hash = (hash * 31 + seedKey.charCodeAt(i)) >>> 0;
  }
  const ratio = 0.03 + (hash % 5) * 0.01; // 3% hadi 7% ya views
  const scaledLikes = Math.floor(views * ratio);
  return Math.max(0, scaledLikes + userLikeDelta);
}

export function getBaseMovieViews(
  _videoId?: string | number,
  _title?: string,
  _category?: string
): number {
  return 0;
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
  language = "sw",
  externalPlayTick = 0,
  isVip = false,
  isPaid = false,
  priceAmount = 200,
  paymentLink = "",
  orderId,
  customerRef,
  targetFirstHourViews = 300,
  onVideoUnlocked,
  onStatsChange,
}: MovieEngagementBoxProps) {
  const isEn = language === "en";
  const resolvedId = String(movie?.id ?? videoId ?? "default");
  const resolvedTitle = movie?.title ?? movieTitle ?? "";
  const storageKey = `movie_kitonga_engagement_${resolvedId}`;
  const firstSeenKey = `movie_kitonga_first_seen_${resolvedId}`;
  const pendingKey = `movie_kitonga_pending_pay_${resolvedId}`;

  const initialBackendViews =
    typeof movie?.views === "number" && Number.isFinite(movie.views)
      ? Math.max(0, Math.floor(movie.views))
      : typeof movie?.views === "string" && Number(movie.views) >= 0
      ? Math.max(0, Math.floor(Number(movie.views)))
      : 0;

  const [playViews, setPlayViews] = useState(0);
  const [autoViews, setAutoViews] = useState(0);
  const [userLikeDelta, setUserLikeDelta] = useState(0);
  const [liked, setLiked] = useState(false);
  const [paymentStarted, setPaymentStarted] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const onStatsChangeRef = useRef(onStatsChange);
  onStatsChangeRef.current = onStatsChange;

  const onVideoUnlockedRef = useRef(onVideoUnlocked);
  onVideoUnlockedRef.current = onVideoUnlocked;

  const totalViews = Math.max(0, initialBackendViews + playViews + autoViews);
  const totalLikes = getStaggeredLikes(
    totalViews,
    userLikeDelta,
    `${resolvedId}|${resolvedTitle}`
  );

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
        setPlayViews(0);
        setUserLikeDelta(0);
        setLiked(false);
      } else {
        const parsed = JSON.parse(raw);
        const savedPlays =
          typeof parsed?.playViews === "number" && Number.isFinite(parsed.playViews)
            ? Math.max(0, Math.floor(parsed.playViews))
            : typeof parsed?.views === "number" && Number.isFinite(parsed.views)
            ? Math.max(0, Math.floor(parsed.views))
            : 0;
        const savedDelta =
          typeof parsed?.userLikeDelta === "number" &&
          Number.isFinite(parsed.userLikeDelta)
            ? Math.floor(parsed.userLikeDelta)
            : 0;
        setPlayViews(savedPlays);
        setUserLikeDelta(savedDelta);
        setLiked(Boolean(parsed?.liked));
      }
    } catch {
      setPlayViews(0);
      setUserLikeDelta(0);
      setLiked(false);
    }

    try {
      const wasStarted = sessionStorage.getItem(pendingKey) === "1";
      setPaymentStarted(wasStarted);
    } catch {}
  }, [pendingKey, storageKey]);

  // Views zinaanza 0, zinapanda ~300 ndani ya saa 1, kisha zinaendelea tu bila kikomo
  useEffect(() => {
    if (typeof window === "undefined") return;

    const explicitCreatedMs =
      parseTimestampMs(movie?.createdAt) ??
      parseTimestampMs(movie?.created_at) ??
      parseTimestampMs(movie?.publishedAt) ??
      parseTimestampMs(movie?.published_at);

    let anchorMs = explicitCreatedMs;
    if (!anchorMs) {
      try {
        const existingFirstSeen = Number(localStorage.getItem(firstSeenKey));
        if (Number.isFinite(existingFirstSeen) && existingFirstSeen > 0) {
          anchorMs = existingFirstSeen;
        } else {
          anchorMs = Date.now();
          localStorage.setItem(firstSeenKey, String(anchorMs));
        }
      } catch {
        anchorMs = Date.now();
      }
    }

    const updateViews = () => {
      const ageMs = Math.max(0, Date.now() - anchorMs!);
      setAutoViews(getEndlessViewsForAge(ageMs, targetFirstHourViews));
    };

    updateViews();
    const timer = window.setInterval(updateViews, 15_000);
    return () => window.clearInterval(timer);
  }, [
    firstSeenKey,
    movie?.createdAt,
    movie?.created_at,
    movie?.publishedAt,
    movie?.published_at,
    targetFirstHourViews,
  ]);

  const persistStats = useCallback(
    (nextPlayViews: number, nextDelta: number, nextLiked: boolean) => {
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(
            storageKey,
            JSON.stringify({
              playViews: nextPlayViews,
              views: nextPlayViews,
              userLikeDelta: nextDelta,
              liked: nextLiked,
            })
          );
        } catch {}
      }
    },
    [storageKey]
  );

  useEffect(() => {
    if (onStatsChangeRef.current) {
      onStatsChangeRef.current({
        views: totalViews,
        likes: totalLikes,
      });
    }
  }, [totalLikes, totalViews]);

  const lastHandledPlayTickRef = useRef(0);
  useEffect(() => {
    if (
      externalPlayTick <= 0 ||
      externalPlayTick === lastHandledPlayTickRef.current
    ) {
      return;
    }
    lastHandledPlayTickRef.current = externalPlayTick;
    const nextPlays = playViews + 1;
    setPlayViews(nextPlays);
    persistStats(nextPlays, userLikeDelta, liked);
  }, [externalPlayTick, liked, persistStats, playViews, userLikeDelta]);

  const handleToggleLike = async () => {
    const nextLiked = !liked;
    const nextDelta = nextLiked ? userLikeDelta + 1 : userLikeDelta - 1;
    const nextLikes = getStaggeredLikes(
      totalViews,
      nextDelta,
      `${resolvedId}|${resolvedTitle}`
    );

    setLiked(nextLiked);
    setUserLikeDelta(nextDelta);
    persistStats(playViews, nextDelta, nextLiked);

    if (onLike) {
      onLike();
    }

    try {
      await fetch("/api/likes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: resolvedId,
          title: resolvedTitle,
          liked: nextLiked,
          likes: nextLikes,
        }),
      });
    } catch {
      // Imeshahifadhiwa kwenye state na localStorage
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
            ❤️ {formatShortCount(totalLikes)} {isEn ? "likes" : "kupenda"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleLike}
            aria-pressed={liked}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              liked
                ? "border-rose-500/70 bg-rose-950/60 text-rose-200 hover:bg-rose-900/60"
                : "border-neutral-700 bg-neutral-900 text-white hover:bg-neutral-800"
            }`}
          >
            {liked ? "❤️" : "👍"} {isEn ? "Like" : "Kupenda"} ({totalLikes})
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
