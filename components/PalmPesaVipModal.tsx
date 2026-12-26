"use client";

import React, { useEffect, useState } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  postId: string;
  episodeId?: string;
  title: string;
  priceLabel: string;
  amount: number;
  onUnlocked: (unlockKey: string) => void;
};

function normalizePhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return `255${digits.slice(1)}`;
  }
  return digits;
}

export default function PalmPesaVipModal({
  open,
  onClose,
  postId,
  episodeId,
  title,
  priceLabel,
  amount,
  onUnlocked,
}: Props) {
  const [phone, setPhone] = useState("");
  const [orderId, setOrderId] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setOrderId("");
      setStatusMsg("");
      setErrorMsg("");
      setSubmitting(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !orderId) return;

    let stopped = false;
    const unlockKey = episodeId ? `${postId}:${episodeId}` : postId;

    const checkStatus = async () => {
      try {
        const res = await fetch(
          `/api/payments/status?orderId=${encodeURIComponent(orderId)}`,
          { cache: "no-store" }
        );
        const data = await res.json().catch(() => ({}));
        if (stopped) return;

        if (data?.paid) {
          setSubmitting(false);
          setStatusMsg("Malipo yamethibitishwa! Video inafunguka...");
          onUnlocked(unlockKey);
          setTimeout(() => {
            if (!stopped) onClose();
          }, 900);
        }
      } catch {
        // Endelea kujaribu kwenye poll inayofuata
      }
    };

    checkStatus();
    const timer = setInterval(checkStatus, 3000);
    const timeout = setTimeout(() => {
      stopped = true;
      clearInterval(timer);
      setSubmitting(false);
      setErrorMsg(
        "Muda wa kusubiri USSD umeisha. Ukishalipa, bonyeza 'Kagua Sasa' tena."
      );
    }, 120_000);

    return () => {
      stopped = true;
      clearInterval(timer);
      clearTimeout(timeout);
    };
  }, [open, orderId, postId, episodeId, onUnlocked, onClose]);

  if (!open) return null;

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");

    const cleanPhone = normalizePhoneInput(phone);
    if (!/^255\d{9}$/.test(cleanPhone)) {
      setErrorMsg("Weka namba sahihi ya simu (mfano 0712345678 au 255712345678).");
      return;
    }

    setSubmitting(true);
    setStatusMsg("Inatuma ombi la malipo PalmPesa...");

    try {
      const res = await fetch("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: cleanPhone,
          postId,
          episodeId: episodeId || undefined,
          amount,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.orderId) {
        setSubmitting(false);
        setErrorMsg(
          String(data?.error || "Imeshindwa kuanzisha malipo. Jaribu tena.")
        );
        return;
      }

      setOrderId(String(data.orderId));
      setStatusMsg(
        "Ombi limetumwa kwenye simu yako. Weka PIN kuthibitisha..."
      );
    } catch {
      setSubmitting(false);
      setErrorMsg("Tatizo la mtandao. Kagua intaneti/VPN kisha jaribu tena.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-950 p-5 text-zinc-100 space-y-4">
        <div className="flex items-start justify-between gap-2 border-b border-zinc-800 pb-3">
          <div>
            <p className="text-[11px] font-bold uppercase text-amber-400">
              Palm Pesa TZ · VIP Checkout
            </p>
            <h3 className="text-sm font-extrabold text-white">{title}</h3>
            <p className="text-xs text-zinc-400">Bei: {priceLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-bold text-zinc-300 hover:bg-zinc-800 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handlePay} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">
              Namba ya Simu (M-Pesa / Tigo Pesa / Airtel Money / HaloPesa)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="07XXXXXXXX au 2557XXXXXXXX"
              disabled={submitting}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none"
            />
          </div>

          {statusMsg && (
            <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {statusMsg}
            </p>
          )}

          {errorMsg && (
            <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-black hover:bg-amber-400 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? "Inasubiri Malipo..." : `Lipia ${priceLabel}`}
          </button>
        </form>
      </div>
    </div>
  );
}
