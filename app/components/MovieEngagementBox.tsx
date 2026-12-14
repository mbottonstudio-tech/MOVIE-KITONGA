"use client";

import React, { useEffect, useState } from "react";
import InfinityPayModal from "./InfinityPayModal";

const UNLOCKED_STORAGE_KEY = "moviekitonga_unlocked_posts_v1";

export default function MovieWatchBox({
  postId,
  title,
  priceTzs = 200,
  videoUrl,
}: {
  postId: string;
  title: string;
  priceTzs?: number;
  videoUrl: string;
}) {
  const [unlocked, setUnlocked] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [checkoutUrl, setCheckoutUrl] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(UNLOCKED_STORAGE_KEY) || "[]");
      if (Array.isArray(saved) && saved.includes(postId)) {
        setUnlocked(true);
      }
    } catch {}
  }, [postId]);

  const startPayment = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/payments/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId,
          title,
          amountTzs: priceTzs,
          videoUrl,
        }),
      });
      const data = await res.json();
      if (data?.orderId && data?.checkoutUrl) {
        setOrderId(data.orderId);
        setCheckoutUrl(data.checkoutUrl);
        setModalOpen(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUnlocked = ({ postId: paidPostId }: { postId: string }) => {
    const finalId = paidPostId || postId;
    try {
      const saved = JSON.parse(localStorage.getItem(UNLOCKED_STORAGE_KEY) || "[]");
      const arr = Array.isArray(saved) ? saved : [];
      if (!arr.includes(finalId)) {
        arr.push(finalId);
        localStorage.setItem(UNLOCKED_STORAGE_KEY, JSON.stringify(arr));
      }
    } catch {}

    setUnlocked(true);
    setModalOpen(false);
  };

  if (unlocked) {
    return (
      <div className="w-full overflow-hidden rounded-xl bg-black">
        <video
          src={videoUrl}
          controls
          autoPlay
          playsInline
          className="aspect-video w-full"
        />
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-slate-900 p-5 text-white">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mt-1 text-sm text-slate-300">
        Lipia {priceTzs} TZS ili kufungua video kamili hapa hapa.
      </p>

      <button
        type="button"
        onClick={startPayment}
        disabled={loading}
        className="mt-4 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
      >
        {loading ? "Inafungua..." : `Lipia ${priceTzs} TZS`}
      </button>

      <InfinityPayModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        orderId={orderId}
        checkoutUrl={checkoutUrl}
        postId={postId}
        amountTzs={priceTzs}
        title={title}
        onUnlocked={handleUnlocked}
      />
    </div>
  );
}
