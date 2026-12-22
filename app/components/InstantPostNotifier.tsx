"use client";

import React, { useState } from "react";

type InstantPostNotifierProps = {
  isAdmin?: boolean;
  vapidPublicKey?: string;
  adminToken?: string;
  onPublishPost?: (post: { title: string; category: string; url: string }) => Promise<void> | void;
};

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

export default function InstantPostNotifier({
  isAdmin = false,
  vapidPublicKey,
  adminToken,
  onPublishPost,
}: InstantPostNotifierProps) {
  const [statusMsg, setStatusMsg] = useState("");
  const [postTitle, setPostTitle] = useState("");
  const [postCategory, setPostCategory] = useState("Single movie");
  const [postUrl, setPostUrl] = useState("/");
  const [sending, setSending] = useState(false);

  const enableNotifications = async () => {
    setStatusMsg("");

    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator)
    ) {
      setStatusMsg("Kifaa au kivinjari hiki hakitumii notifications.");
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setStatusMsg("Ujumbe haujawashwa (umekataliwa au kufungwa).");
      return;
    }

    try {
      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      const publicKey = vapidPublicKey || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
      let subscription: PushSubscription | null = null;

      if (publicKey && "pushManager" in registration) {
        const existing = await registration.pushManager.getSubscription();
        subscription =
          existing ??
          (await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
          }));
      }

      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "subscribe",
          subscription: subscription ? subscription.toJSON() : null,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMsg(data?.error || `Imeshindikana kusajili push (${res.status}).`);
        return;
      }

      await registration.showNotification("MOVIE KITONGA", {
        body: "Umewasha taarifa za papo hapo! Utapata ujumbe kila post mpya inapopostiwa.",
        icon: "/Gemini_Generated_Image_tx43s8tx43s8tx43_2.png",
      });

      setStatusMsg(
        subscription
          ? "Umewasha ujumbe wa papo hapo na kusajiliwa kwenye server."
          : "Umewasha ujumbe wa ndani (weka VAPID_PUBLIC_KEY kwa push za mbali)."
      );
    } catch {
      setStatusMsg("Hitilafu wakati wa kuwasha notifications.");
    }
  };

  const handleInstantPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = postTitle.trim();
    if (!cleanTitle) {
      setStatusMsg("Tafadhali weka jina la post kabla ya kutuma.");
      return;
    }

    setSending(true);
    setStatusMsg("");

    try {
      const targetUrl = postUrl.trim() || "/";
      const bodyText = `${cleanTitle} (${postCategory}) — Imewekwa sasa hivi!`;

      if (onPublishPost) {
        await onPublishPost({
          title: cleanTitle,
          category: postCategory,
          url: targetUrl,
        });
      }

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }

      const res = await fetch("/api/push", {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "broadcast",
          title: `MOVIE KITONGA · ${postCategory}`,
          body: bodyText,
          url: targetUrl,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusMsg(data?.error || `Post imerekodiwa, lakini /api/push imerudisha ${res.status}.`);
        return;
      }

      if (Notification.permission === "granted" && "serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(`MOVIE KITONGA · ${postCategory}`, {
          body: bodyText,
          icon: "/Gemini_Generated_Image_tx43s8tx43s8tx43_2.png",
          data: { url: targetUrl },
        });
      }

      setPostTitle("");
      setStatusMsg(
        `Imetumwa. Waliofikiwa: ${data?.sent ?? 0}/${data?.totalSubscribers ?? 0}.`
      );
    } catch {
      setStatusMsg("Imeshindikana kutuma ujumbe kwa sasa.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-xl border border-amber-500/35 bg-zinc-900/90 p-3 space-y-3 text-xs text-zinc-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-extrabold text-amber-400">Taarifa za Post Papo Hapo</p>
          <p className="text-[11px] text-zinc-400">
            Washa ujumbe ili upate taarifa mara tu post mpya inapopostiwa.
          </p>
        </div>

        <button
          type="button"
          onClick={enableNotifications}
          className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-extrabold text-black hover:bg-amber-400 transition cursor-pointer"
        >
          🔔 Washa Ujumbe
        </button>
      </div>

      {isAdmin && (
        <form onSubmit={handleInstantPublish} className="space-y-2 border-t border-zinc-800 pt-2.5">
          <p className="text-[11px] font-bold text-emerald-400">
            Chapisha na Tuma Ujumbe Muda Huohuo:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              placeholder="Jina la movie / season / simulizi..."
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
            />
            <input
              type="text"
              value={postCategory}
              onChange={(e) => setPostCategory(e.target.value)}
              placeholder="Aina (mf. Single movie, Season)"
              className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={postUrl}
              onChange={(e) => setPostUrl(e.target.value)}
              placeholder="Link ya post (mf. /)"
              className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending}
              className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-extrabold text-black hover:bg-emerald-400 disabled:opacity-60 transition cursor-pointer"
            >
              {sending ? "Inatuma..." : "✈ Post & Tuma Ujumbe"}
            </button>
          </div>
        </form>
      )}

      {statusMsg && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-200">
          {statusMsg}
        </p>
      )}
    </div>
  );
}
