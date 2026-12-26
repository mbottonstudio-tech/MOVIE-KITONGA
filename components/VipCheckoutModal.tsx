"use client";

import { useState } from "react";

interface Props {
  open: boolean;
  onClose: () => void;
  videoId: string;
  title: string;
  priceTzs: number;
  userId: string;
  onUnlocked: () => void;
}

export function VipCheckoutModal({ open, onClose, videoId, title, priceTzs, userId, onUnlocked }: Props) {
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  if (!open) return null;

  async function startPayment(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setStatusMsg("");

    try {
      const res = await fetch("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId, phone, userId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error || "Imeshindwa kutuma ombi.");
        return;
      }

      setStatusMsg("Prompt imetumwa kwenye simu yako. Thibitisha PIN...");

      const poll = setInterval(async () => {
        const check = await fetch(
          `/api/videos/${encodeURIComponent(videoId)}/access?userId=${encodeURIComponent(userId)}`
        );
        const access = await check.json();
        if (access.unlocked) {
          clearInterval(poll);
          onUnlocked();
          onClose();
        }
      }, 3000);

      setTimeout(() => clearInterval(poll), 120000);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-2xl border border-amber-500/30 bg-zinc-950 text-white p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-block text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold">
              Movie Kitonga VIP
            </span>
            <h3 className="text-lg font-bold mt-1 line-clamp-1">{title}</h3>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-white text-sm">
            ✕
          </button>
        </div>

        <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-3 flex items-center justify-between">
          <span className="text-xs text-zinc-400">Kiasi cha kulipa (Admin)</span>
          <span className="text-base font-extrabold text-amber-400">
            TZS {priceTzs.toLocaleString()}
          </span>
        </div>

        <form onSubmit={startPayment} className="space-y-3">
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Namba ya simu (07XXXXXXXX)"
            className="w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3.5 py-2.5 text-sm outline-none focus:border-amber-400"
          />

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl py-2.5 text-sm font-bold bg-gradient-to-r from-amber-500 to-orange-500 text-black hover:opacity-95 disabled:opacity-50"
          >
            {loading ? "Inatuma ombi..." : `Lipa TZS ${priceTzs.toLocaleString()} Sasa`}
          </button>
        </form>

        {statusMsg && <p className="text-xs text-amber-200/90 text-center">{statusMsg}</p>}
      </div>
    </div>
  );
}
