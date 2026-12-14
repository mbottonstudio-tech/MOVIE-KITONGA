"use client";

import React, { useEffect, useState } from "react";

type InfinityPayModalProps = {
  isOpen: boolean;
  onClose: () => void;
  orderId: string;
  checkoutUrl: string;
  postId: string;
  amountTzs: number;
  title?: string;
  onUnlocked: (payload: { postId: string; orderId: string; videoUrl?: string | null }) => void;
};

export default function InfinityPayModal({
  isOpen,
  onClose,
  orderId,
  checkoutUrl,
  postId,
  amountTzs,
  title,
  onUnlocked,
}: InfinityPayModalProps) {
  const [statusText, setStatusText] = useState(
    "Kamilisha malipo hapa hapa. Video itajifungua yenyewe baada ya malipo."
  );

  useEffect(() => {
    if (!isOpen || !orderId) return;

    let cancelled = false;

    const checkStatus = async () => {
      try {
        const res = await fetch(
          `/api/payments/status?orderId=${encodeURIComponent(orderId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data?.unlocked) {
          setStatusText("Malipo yamethibitishwa! Video inajifungua...");
          onUnlocked({
            postId: data.postId || data.videoId || postId,
            orderId,
            videoUrl: data.videoUrl ?? null,
          });
        }
      } catch (err) {
        console.error("Status check error:", err);
      }
    };

    checkStatus();
    const timer = setInterval(checkStatus, 3000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isOpen, orderId, postId, onUnlocked]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3">
      <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-[#16325b] px-4 py-3 text-white">
          <div>
            <p className="text-[11px] opacity-80">Malipo · {amountTzs} TZS</p>
            <h3 className="text-sm font-bold">{title || "Fungua Video"}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-white/15 px-2.5 py-1 text-xs font-semibold hover:bg-white/25"
          >
            Funga
          </button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-700">
          {statusText}
        </div>

        <div className="h-[500px] w-full bg-white">
          <iframe
            src={checkoutUrl}
            title="Malipo ya InfinityPay"
            className="h-full w-full border-0"
            allow="payment"
          />
        </div>
      </div>
    </div>
  );
}
