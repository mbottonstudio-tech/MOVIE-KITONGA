"use client";

import React, { useState } from "react";

type InstantPostNotifierProps = {
  isAdmin?: boolean;
  onPublishPost?: (post: { title: string; category: string; url: string }) => void;
};

export default function InstantPostNotifier({
  isAdmin = false,
  onPublishPost,
}: InstantPostNotifierProps) {
  const [statusMsg, setStatusMsg] = useState("");
  const [postTitle, setPostTitle] = useState("");
  const [postCategory, setPostCategory] = useState("Single movie");
  const [postUrl, setPostUrl] = useState("/");
  const [sending, setSending] = useState(false);

  const enableNotifications = async () => {
    setStatusMsg("");

    if (typeof window === "undefined" || !("Notification" in window)) {
      setStatusMsg("Kifaa au kivinjari hiki hakitumii notifications.");
      return;
    }

    if (!("serviceWorker" in navigator)) {
      setStatusMsg("Service Worker haipatikani kwenye kivinjari hiki.");
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setStatusMsg("Ujumbe haujawashwa (umekataliwa au kufungwa).");
      return;
    }

    const registration = await navigator.serviceWorker.register("/sw.js");
    const fakeSubscriptionEndpoint = `webpush://moviekitonga/${encodeURIComponent(
      navigator.userAgent.slice(0, 40)
    )}`;

    await fetch("/api/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscription: {
          endpoint: fakeSubscriptionEndpoint,
        },
      }),
    });

    await registration.showNotification("MOVIE KITONGA", {
      body: "Umewasha taarifa za papo hapo! Utapata ujumbe kila post mpya inapopostiwa.",
      icon: "/Gemini_Generated_Image_tx43s8tx43s8tx43_2.png",
    });

    setStatusMsg("Umewasha ujumbe wa papo hapo kikamilifu.");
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

      await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `MOVIE KITONGA · ${postCategory}`,
          body: bodyText,
          url: targetUrl,
        }),
      });

      if (typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "granted" && "serviceWorker" in navigator) {
          const reg = await navigator.serviceWorker.ready;
          await reg.showNotification(`MOVIE KITONGA · ${postCategory}`, {
            body: bodyText,
            icon: "/Gemini_Generated_Image_tx43s8tx43s8tx43_2.png",
            data: { url: targetUrl },
          });
        }
      }

      if (onPublishPost) {
        onPublishPost({
          title: cleanTitle,
          category: postCategory,
          url: targetUrl,
        });
      }

      setPostTitle("");
      setStatusMsg("Post imetumwa na ujumbe umeachiwa kwa muda husika.");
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
