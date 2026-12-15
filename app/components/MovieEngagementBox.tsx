"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export type EngagementStatsSnapshot = {
  views: number;
  likes: number;
};

type MovieEngagementBoxProps = {
  videoId: string;
  movieTitle?: string;
  category?: string;
  description?: string;
  language?: "sw" | "en";
  externalPlayTick?: number;
  isVip?: boolean;
  isPaid?: boolean;
  priceAmount?: number;
  paymentLink?: string;
  previewUrl?: string;
  orderId?: string;
  customerRef?: string;
  onVideoUnlocked?: (unlockedUrl: string) => void;
  onStatsChange?: (stats: EngagementStatsSnapshot) => void;
};

export function getBaseMovieViews(
  _idStr?: string,
  _title?: string,
  _category?: string
): number {
  return 0;
}

export function formatShortCount(count: number): string {
  const safe = Math.max(0, Math.floor(Number(count) || 0));
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (safe >= 1_000) {
    return `${(safe / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(safe);
}

const ENGAGEMENT_PREFIX = "movie_kitonga_engagement_";

function readLocalViews(videoId: string): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem(`${ENGAGEMENT_PREFIX}${videoId}`);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Math.max(0, Math.floor(Number(parsed?.views) || 0));
  } catch {
    return 0;
  }
}

function writeLocalViews(videoId: string, views: number) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      `${ENGAGEMENT_PREFIX}${videoId}`,
      JSON.stringify({
        views: Math.max(0, Math.floor(views)),
        likes: 0,
      })
    );
  } catch {}
}

export default function MovieEngagementBox({
  videoId,
  movieTitle,
  language = "sw",
  externalPlayTick = 0,
  onStatsChange,
}: MovieEngagementBoxProps) {
  const isEn = language === "en";
  const [views, setViews] = useState<number>(0);

  const lastCountedKeyRef = useRef<string>("");
  const lastPostAtRef = useRef<number>(0);
  const onStatsChangeRef = useRef(onStatsChange);
  onStatsChangeRef.current = onStatsChange;

  const publishViews = useCallback(
    (nextViews: number) => {
      const safeViews = Math.max(0, Math.floor(nextViews));
      writeLocalViews(videoId, safeViews);
      onStatsChangeRef.current?.({ views: safeViews, likes: 0 });
    },
    [videoId]
  );

  const recordAutoView = useCallback(
    async (nextViewsValue: number) => {
      const now = Date.now();
      if (now - lastPostAtRef.current < 1200) return;
      lastPostAtRef.current = now;

      try {
        const res = await fetch("/api/engagement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoId,
            action: "VIEW",
            type: "view",
            views: nextViewsValue,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const serverViews = Math.max(
            0,
            Math.floor(
              Number(
                data?.views ?? data?.record?.views ?? data?.stats?.views ?? 0
              ) || 0
            )
          );
          if (serverViews > 0) {
            setViews((prev) => {
              const finalViews = Math.max(prev, serverViews);
              publishViews(finalViews);
              return finalViews;
            });
          }
        }
      } catch {}
    },
    [videoId, publishViews]
  );

  useEffect(() => {
    let active = true;
    const localViews = readLocalViews(videoId);
    setViews(localViews);
    publishViews(localViews);

    (async () => {
      try {
        const res = await fetch(
          `/api/engagement?videoId=${encodeURIComponent(videoId)}`,
          { cache: "no-store" }
        );
        if (!res.ok || !active) return;
        const data = await res.json();
        const serverViews = Math.max(
          0,
          Math.floor(
            Number(
              data?.views ??
                data?.records?.[videoId]?.views ??
                data?.record?.views ??
                0
            ) || 0
          )
        );
        const merged = Math.max(serverViews, readLocalViews(videoId));
        if (active) {
          setViews(merged);
          publishViews(merged);
        }
      } catch {}
    })();

    return () => {
      active = false;
    };
  }, [videoId, publishViews]);

  useEffect(() => {
    if (!videoId) return;
    const eventKey = `${videoId}::${externalPlayTick}`;
    if (lastCountedKeyRef.current === eventKey) return;
    lastCountedKeyRef.current = eventKey;

    setViews((prev) => {
      const next = prev + 1;
      publishViews(next);
      recordAutoView(next);
      return next;
    });
  }, [videoId, externalPlayTick, publishViews, recordAutoView]);

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 px-3.5 py-2.5 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-bold text-amber-400 truncate">
          {movieTitle || (isEn ? "Auto Views" : "Views za Kiotomatiki")}
        </p>
        <p className="text-xs font-extrabold text-zinc-100">
          {formatShortCount(views)} {isEn ? "Auto Views" : "Watazamaji (Auto)"}
        </p>
      </div>
      <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300 shrink-0">
        {isEn ? "Auto Active" : "Auto Inafanya Kazi"}
      </span>
    </div>
  );
}
