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

function hashSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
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
 * Kila video ina mwendo wake tofauti (si sawa kwa video zote),
 * huanza na 0, hupanda taratibu ndani ya saa 1, na kuendelea bila mwisho.
 */
export function getEndlessViewsForAge(
  ageMs: number,
  targetFirstHour = 300,
  seedKey = "movie"
): number {
  if (!Number.isFinite(ageMs) || ageMs <= 0) {
    return 0;
  }

  const seed = hashSeed(seedKey);
  // Tofauti ya kasi ya video (0.72x hadi 1.38x) ili kila video iwe na mwendo wake
  const paceMultiplier = 0.72 + (seed % 67) * 0.01;
  // Tofauti ndogo ya kuanzia ndani ya dakika za mwanzo (0 hadi 24)
  const initialJitter = seed % 25;

  const elapsedMinutes = ageMs / 60_000;
  const effectiveHourTarget = Math.max(80, Math.round(targetFirstHour * paceMultiplier));

  if (elapsedMinutes <= 60) {
    const progress = elapsedMinutes / 60;
    const ramped = Math.round(effectiveHourTarget * progress);
    return elapsedMinutes < 0.25 ? 0 : Math.min(effectiveHourTarget, ramped + Math.min(initialJitter, ramped));
  }

  const extraMinutes = elapsedMinutes - 60;
  const perMinuteRate = 0.3 + (seed % 35) * 0.01; // 0.30 hadi 0.64 views/dakika
  return effectiveHourTarget + initialJitter + Math.round(extraMinutes * perMinuteRate);
}

/**
 * Kanuni moja ya pamoja ya views ili nje (kadi) na ndani (video) viwe sawa.
 */
export function computeMovieViews(params: {
  id?: string | number;
  title?: string;
  backendViews?: number | string;
  playViews?: number;
  createdAt?: string | number;
  created_at?: string | number;
  publishedAt?: string | number;
  published_at?: string | number;
  targetFirstHourViews?: number;
  nowMs?: number;
}): number {
  const {
    id,
    title = "",
    backendViews = 0,
    playViews = 0,
    createdAt,
    created_at,
    publishedAt,
    published_at,
    targetFirstHourViews = 300,
    nowMs = Date.now(),
  } = params;

  const seedKey = `${id ?? "default"}|${title}`;
  const explicitCreatedMs =
    parseTimestampMs(createdAt) ??
    parseTimestampMs(created_at) ??
    parseTimestampMs(publishedAt) ??
    parseTimestampMs(published_at);

  const parsedBackend =
    typeof backendViews === "number" && Number.isFinite(backendViews)
      ? Math.max(0, Math.floor(backendViews))
      : typeof backendViews === "string" && Number(backendViews) >= 0
      ? Math.max(0, Math.floor(Number(backendViews)))
      : 0;

  let ageMs = 0;
  if (explicitCreatedMs) {
    ageMs = Math.max(0, nowMs - explicitCreatedMs);
  } else {
    // Ikikosekana createdAt, tumia mpangilio wa pamoja kwa video husika ili zisifanane
    const seed = hashSeed(seedKey);
    const baseOffsetMinutes = seed % 140; // dakika 0 hadi 139
    ageMs = baseOffsetMinutes * 60_000;
  }

  const auto = getEndlessViewsForAge(ageMs, targetFirstHourViews, seedKey);
  return Math.max(0, parsedBackend + Math.max(0, Math.floor(playViews)) + auto);
}

/**
 * Likes zinapishana na views (chini ya views kwa asilimia tofauti kwa kila video)
 * na zinaongezeka/kupungua kulingana na mibofyo ya mtumiaji.
 */
export function getStaggeredLikes(
  views: number,
  userLikeDelta: number,
  seedKey: string
): number {
  const safeViews = Math.max(0, Math.floor(views));
  const safeDelta = Math.floor(userLikeDelta);

  if (safeViews < 6) {
    return Math.max(0, safeDelta);
  }

  const hash = hashSeed(seedKey);
  const ratio = 0.04 + (hash % 8) * 0.01; // 4% hadi 11% ya views
  const scaledLikes = Math.max(1, Math.floor(safeViews * ratio));
  return Math.max(0, scaledLikes + safeDelta);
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
  const seedKey = `${resolvedId}|${resolvedTitle}`;
  const storageKey = `movie_kitonga_engagement_${resolvedId}`;
  const pendingKey = `movie_kitonga_pending_pay_${resolvedId}`;

  const [playViews, setPlayViews] = useState(0);
  const [highWaterViews, setHighWaterViews] = useState(0);
  const [userLikeDelta, setUserLikeDelta] = useState(0);
  const [liked, setLiked] = useState(false);
  const [tickNow, setTickNow] = useState<number>(() => Date.now());
  const [paymentStarted, setPaymentStarted] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const onStatsChangeRef = useRef(onStatsChange);
  onStatsChangeRef.current = onStatsChange;

  const onVideoUnlockedRef = useRef(onVideoUnlocked);
  onVideoUnlockedRef.current = onVideoUnlocked;

  // Pakia data iliyohifadhiwa (ikiwemo highWaterViews ili ukifanya refresh au ikitokea hitilafu isishuke)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const savedPlays =
          typeof parsed?.playViews === "number" && Number.isFinite(parsed.playViews)
            ? Math.max(0, Math.floor(parsed.playViews))
            : typeof parsed?.views === "number" && Number.isFinite(parsed.views)
            ? Math.max(0, Math.floor(parsed.views))
            : 0;
        const savedHighWater =
          typeof parsed?.highWaterViews === "number" &&
          Number.isFinite(parsed.highWaterViews)
            ? Math.max(0, Math.floor(parsed.highWaterViews))
            : 0;
        const savedDelta =
          typeof parsed?.userLikeDelta === "number" &&
          Number.isFinite(parsed.userLikeDelta)
            ? Math.floor(parsed.userLikeDelta)
            : 0;

        setPlayViews((prev) => Math.max(prev, savedPlays));
        setHighWaterViews((prev) => Math.max(prev, savedHighWater, savedPlays));
        setUserLikeDelta((prev) => (savedDelta !== 0 ? savedDelta : prev));
        setLiked(Boolean(parsed?.liked));
      }
    } catch {}

    try {
      const wasStarted = sessionStorage.getItem(pendingKey) === "1";
      setPaymentStarted(wasStarted);
    } catch {}
  }, [pendingKey, storageKey]);

  // Sasisha muda kila sekunde 15
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTickNow(Date.now());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const computedViews = computeMovieViews({
    id: resolvedId,
    title: resolvedTitle,
    backendViews: movie?.views,
    playViews,
    createdAt: movie?.createdAt,
    created_at: movie?.created_at,
    publishedAt: movie?.publishedAt,
    published_at: movie?.published_at,
    targetFirstHourViews,
    nowMs: tickNow,
  });

  // Zuia kushuka chini ya highWaterViews ukifanya refresh au ikitokea hitilafu yoyote
  const totalViews = Math.max(computedViews, highWaterViews);
  const totalLikes = getStaggeredLikes(totalViews, userLikeDelta, seedKey);

  const persistStats = useCallback(
    (
      nextPlayViews: number,
      nextHighWater: number,
      nextDelta: number,
      nextLiked: boolean
    ) => {
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(
            storageKey,
            JSON.stringify({
              playViews: nextPlayViews,
              views: nextPlayViews,
              highWaterViews: nextHighWater,
              userLikeDelta: nextDelta,
              liked: nextLiked,
            })
          );
        } catch {}
      }
    },
    [storageKey]
  );

  // Hifadhi highWaterViews kila totalViews inapopanda na arifu parent (kadi/ukurasa)
  useEffect(() => {
    if (totalViews > highWaterViews) {
      setHighWaterViews(totalViews);
      persistStats(playViews, totalViews, userLikeDelta, liked);
    }
    if (onStatsChangeRef.current) {
      onStatsChangeRef.current({
        views: totalViews,
        likes: totalLikes,
      });
    }
  }, [
    highWaterViews,
    liked,
    persistStats,
    playViews,
    totalLikes,
    totalViews,
    userLikeDelta,
  ]);

  const lastHandledPlayTickRef = useRef(0);
  useEffect(() => {
    if (
      externalPlayTick <= 0 ||
      externalPlayTick === lastHandledPlayTickRef.current
    ) {
      return;
    }
    lastHandledPlayTickRef.current = externalPlayTick;
    setPlayViews((prev) => {
      const nextPlays = prev + 1;
      const nextWater = Math.max(highWaterViews, computedViews + 1);
      setHighWaterViews(nextWater);
      persistStats(nextPlays, nextWater, userLikeDelta, liked);
      return nextPlays;
    });
  }, [
    computedViews,
    externalPlayTick,
    highWaterViews,
    liked,
    persistStats,
    userLikeDelta,
  ]);

  const handleToggleLike = async () => {
    const nextLiked = !liked;
    const nextDelta = nextLiked ? userLikeDelta + 1 : userLikeDelta - 1;
    const nextLikes = getStaggeredLikes(totalViews, nextDelta, seedKey);

    setLiked(nextLiked);
    setUserLikeDelta(nextDelta);
    persistStats(playViews, totalViews, nextDelta, nextLiked);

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
    } catch {}
  };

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
