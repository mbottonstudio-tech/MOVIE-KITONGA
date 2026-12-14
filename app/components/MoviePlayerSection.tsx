"use client";

import React from "react";
import { VipPaymentButton } from "./VipPaymentButton";

export interface MovieItem {
  id: string;
  title: string;
  price?: number | string;
  isVip?: boolean;
  paymentLink?: string | null;
  payment_link?: string | null;
  paymentUrl?: string | null;
  payment_url?: string | null;
  checkoutUrl?: string | null;
  checkout_url?: string | null;
  trailerUrl?: string | null;
  videoUrl?: string | null;
  description?: string | null;
}

interface MoviePlayerSectionProps {
  movie: MovieItem;
  isUnlocked?: boolean;
  onClose?: () => void;
}

function resolvePrice(rawPrice?: number | string): number {
  if (typeof rawPrice === "number" && Number.isFinite(rawPrice) && rawPrice > 0) {
    return Math.round(rawPrice);
  }
  if (typeof rawPrice === "string") {
    const numeric = Number(rawPrice.replace(/[^0-9.]/g, ""));
    if (Number.isFinite(numeric) && numeric > 0) {
      return Math.round(numeric);
    }
  }
  return 200;
}

function resolvePaymentUrl(movie: MovieItem): string {
  const raw =
    movie.paymentLink ||
    movie.payment_link ||
    movie.paymentUrl ||
    movie.payment_url ||
    movie.checkoutUrl ||
    movie.checkout_url ||
    "";
  const trimmed = String(raw).trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return trimmed;
  return `https://${trimmed}`;
}

export function MoviePlayerSection({
  movie,
  isUnlocked = false,
  onClose,
}: MoviePlayerSectionProps) {
  const price = resolvePrice(movie.price);
  const paymentUrl = resolvePaymentUrl(movie);
  const canWatchFull = !movie.isVip || isUnlocked;

  return (
    <section className="w-full rounded-2xl border border-amber-500/30 bg-neutral-950 p-4 text-white shadow-xl">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <span className="inline-block rounded bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-amber-400">
            {movie.isVip ? `Maudhui ya VIP · ${price.toLocaleString()} TZS` : "Bure"}
          </span>
          <h2 className="mt-1 text-xl font-bold text-white">{movie.title}</h2>
          {movie.description ? (
            <p className="mt-1 text-sm text-neutral-300">{movie.description}</p>
          ) : null}
        </div>

        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800 cursor-pointer"
          >
            ✕ Funga
          </button>
        ) : null}
      </div>

      {/* Eneo la Video / Kionjo */}
      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-black">
        {canWatchFull && movie.videoUrl ? (
          <div className="aspect-video w-full">
            <iframe
              src={movie.videoUrl}
              title={movie.title}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : movie.trailerUrl ? (
          <div className="aspect-video w-full">
            <iframe
              src={movie.trailerUrl}
              title={`${movie.title} - Kionjo`}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <div className="flex aspect-video w-full flex-col items-center justify-center p-6 text-center">
            <p className="text-base font-bold text-amber-400">
              Video Kamili ya VIP Imefungwa · Lipa {price.toLocaleString()} TZS kufungua
            </p>
            <p className="mt-1 max-w-md text-xs text-neutral-400">
              Bofya kitufe cha malipo hapa chini ili kwenda moja kwa moja kwenye link ya malipo.
            </p>
          </div>
        )}
      </div>

      {/* Sehemu ya Malipo ya Moja kwa Moja kupitia Link */}
      {movie.isVip && !isUnlocked ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/30 bg-neutral-900/90 p-4">
          <div>
            <p className="text-sm font-bold text-white">
              Fungua {movie.title} kwa {price.toLocaleString()} TZS
            </p>
            <p className="text-xs text-neutral-300">
              Utapelekwa moja kwa moja kwenye link ya malipo bila kujaza namba ndani ya popup.
            </p>
          </div>

          {paymentUrl ? (
            <VipPaymentButton
              paymentUrl={paymentUrl}
              amount={price}
              currency="TZS"
              openInNewTab={true}
            />
          ) : (
            <span className="rounded-lg bg-neutral-800 px-4 py-2 text-xs font-semibold text-neutral-400">
              Link ya malipo haipo
            </span>
          )}
        </div>
      ) : null}
    </section>
  );
}

export default MoviePlayerSection;
