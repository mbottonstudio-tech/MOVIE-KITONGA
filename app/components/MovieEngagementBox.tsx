"use client";

import React from "react";
import { VipPaymentButton } from "@/components/VipPaymentButton";

export interface EngagementMovieData {
  id?: string | number;
  title?: string;
  price?: number | string;
  isVip?: boolean;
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

interface MovieEngagementBoxProps {
  movie: EngagementMovieData;
  isUnlocked?: boolean;
  onLike?: () => void;
}

function parsePrice(rawPrice?: number | string): number {
  if (typeof rawPrice === "number" && !Number.isNaN(rawPrice) && rawPrice > 0) {
    return rawPrice;
  }
  if (typeof rawPrice === "string") {
    const cleaned = Number(rawPrice.replace(/[^0-9.]/g, ""));
    if (!Number.isNaN(cleaned) && cleaned > 0) {
      return cleaned;
    }
  }
  return 200;
}

function parsePaymentUrl(movie: EngagementMovieData): string {
  const raw =
    movie.paymentLink ||
    movie.payment_link ||
    movie.paymentUrl ||
    movie.payment_url ||
    movie.checkoutUrl ||
    movie.checkout_url ||
    "";

  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function MovieEngagementBox({
  movie,
  isUnlocked = false,
  onLike,
}: MovieEngagementBoxProps) {
  const price = parsePrice(movie.price);
  const paymentUrl = parsePaymentUrl(movie);
  const showPayButton = Boolean(movie.isVip) && !isUnlocked;

  return (
    <div className="mt-4 rounded-2xl border border-neutral-800 bg-neutral-950/90 p-4 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-300">
          <span>👁️ {movie.views ?? 0} WATAZAMAJI</span>
          <span>❤️ {movie.likes ?? 0} kupenda</span>
          <span>💬 {movie.commentsCount ?? 0} maoni</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onLike ? (
            <button
              type="button"
              onClick={onLike}
              className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-neutral-800"
            >
              👍 Kupenda ({movie.likes ?? 0})
            </button>
          ) : null}

          {showPayButton ? (
            paymentUrl ? (
              <VipPaymentButton
                paymentUrl={paymentUrl}
                amount={price}
                currency="TZS"
                label={`Lipia ${price} TZS Hapa`}
                openInNewTab={true}
              />
            ) : (
              <span className="rounded-lg bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-neutral-400">
                Link ya malipo haipo
              </span>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default MovieEngagementBox;
