"use client";

import React from "react";
import { VipPaymentButton } from "@/components/VipPaymentButton";

interface MovieItem {
  id: string;
  title: string;
  price?: number;
  isVip?: boolean;
  paymentLink?: string | null;
  trailerUrl?: string | null;
}

interface MovieVipSectionProps {
  movie: MovieItem;
}

export function MovieVipSection({ movie }: MovieVipSectionProps) {
  const price = movie.price ?? 200;

  return (
    <section className="rounded-xl border border-amber-500/30 bg-neutral-900/90 p-4 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-400">
            Maudhui ya VIP · {price} TZS
          </p>
          <h3 className="text-base font-bold text-white">{movie.title}</h3>
          <p className="text-xs text-neutral-300">
            Bofya kitufe kufungua ukurasa wa malipo moja kwa moja.
          </p>
        </div>

        <VipPaymentButton
          paymentUrl={movie.paymentLink}
          amount={price}
          currency="TZS"
          openInNewTab={true}
        />
      </div>
    </section>
  );
}
