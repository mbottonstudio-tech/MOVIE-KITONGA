"use client";

import React, { useCallback, useEffect, useState } from "react";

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
  onUnlockChange?: (unlocked: boolean) => void;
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
  onUnlockChange,
}: MoviePlayerSectionProps) {
  const price = resolvePrice(movie.price);
  const paymentUrl = resolvePaymentUrl(movie);

  const unlockStorageKey = `movie_kitonga_unlocked_${String(movie.id)}`;
  const [localUnlocked, setLocalUnlocked] = useState<boolean>(Boolean(isUnlocked));
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState<boolean>(false);

  const syncStoredState = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const savedUnlocked = window.localStorage.getItem(unlockStorageKey) === "true";
      if (savedUnlocked) {
        setLocalUnlocked(true);
        onUnlockChange?.(true);
      } else {
        setLocalUnlocked(Boolean(isUnlocked));
      }
    } catch {
      setLocalUnlocked(Boolean(isUnlocked));
    }
  }, [isUnlocked, onUnlockChange, unlockStorageKey]);

  useEffect(() => {
    syncStoredState();
  }, [syncStoredState]);

  const handleOpenInlinePayment = () => {
    if (!paymentUrl) return;
    setIsPaymentModalOpen(true);
  };

  const handleConfirmPaymentAndUnlock = () => {
    setLocalUnlocked(true);
    setIsPaymentModalOpen(false);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(unlockStorageKey, "true");
      } catch {}
    }
    onUnlockChange?.(true);
  };

  const canWatchFull = !movie.isVip || localUnlocked;

  return (
    <section className="w-full rounded-2xl border border-amber-500/30 bg-neutral-950 p-4 text-white shadow-xl">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <span className="inline-block rounded bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-amber-400">
            {movie.isVip
              ? localUnlocked
                ? "VIP Imefunguliwa"
                : `Maudhui ya VIP · ${price.toLocaleString()} TZS`
              : "Bure"}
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
              Bofya kitufe cha malipo hapa chini ili kufungua ukurasa wa malipo hapo hapo ndani ya tovuti.
            </p>
          </div>
        )}
      </div>

      {/* Sehemu ya Malipo Ndani ya Tovuti */}
      {movie.isVip && !localUnlocked ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/30 bg-neutral-900/90 p-4">
          <div>
            <p className="text-sm font-bold text-white">
              Fungua {movie.title} kwa {price.toLocaleString()} TZS
            </p>
            <p className="text-xs text-neutral-300">
              Ukurasa wa malipo utafunguka hapo hapo ndani ya tovuti bila kukutoa kwenye web.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {paymentUrl ? (
              <button
                type="button"
                onClick={handleOpenInlinePayment}
                className="inline-flex items-center justify-center rounded-lg bg-[#f59e0b] px-5 py-2.5 text-sm font-bold text-black hover:bg-[#d97706] active:scale-[0.99] transition cursor-pointer"
              >
                Lipia {price.toLocaleString()} TZS Hapa
              </button>
            ) : (
              <span className="rounded-lg bg-neutral-800 px-4 py-2 text-xs font-semibold text-neutral-400">
                Link ya malipo haipo
              </span>
            )}

            <button
              type="button"
              onClick={handleConfirmPaymentAndUnlock}
              className="rounded-lg border border-emerald-500/50 bg-emerald-600/20 px-4 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-600/30 cursor-pointer"
            >
              ✓ Nimemaliza Kulipa — Fungua Video
            </button>
          </div>
        </div>
      ) : null}

      {/* Modal ya Malipo Ndani ya Tovuti (Bila Kumtoa Mtumiaji Kwenye Web) */}
      {isPaymentModalOpen && paymentUrl ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-neutral-950 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-800 px-4 py-3">
              <div>
                <h3 className="text-sm font-bold text-amber-400">
                  Malipo ya {movie.title} ({price.toLocaleString()} TZS)
                </h3>
                <p className="text-[11px] text-neutral-400">
                  Kama ukurasa wa malipo ukigoma kuonekana ndani ya fremu, funga dirisha hili na ubofye &quot;Nimemaliza Kulipa — Fungua Video&quot;.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(false)}
                className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1 text-xs font-semibold text-neutral-200 hover:bg-neutral-800 cursor-pointer"
              >
                ✕ Funga
              </button>
            </div>

            <div className="h-[460px] w-full bg-white">
              <iframe
                src={paymentUrl}
                title={`Malipo - ${movie.title}`}
                className="h-full w-full border-0"
                allow="payment"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-800 bg-neutral-900 px-4 py-3">
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(false)}
                className="rounded-lg border border-neutral-700 bg-neutral-800 px-4 py-2 text-xs font-semibold text-neutral-200 hover:bg-neutral-700 cursor-pointer"
              >
                Rudi Kwenye Filamu
              </button>
              <button
                type="button"
                onClick={handleConfirmPaymentAndUnlock}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-black hover:bg-emerald-400 cursor-pointer"
              >
                ✓ Nimemaliza Kulipa — Fungua Video
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default MoviePlayerSection;
