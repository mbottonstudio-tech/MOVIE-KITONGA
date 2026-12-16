"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type MovieItem = Record<string, unknown> & {
  id?: string | number;
  slug?: string;
  title?: string;
  category?: string;
  download_url?: string;
  video_url?: string;
  stream_url?: string;
  url?: string;
  thumbnail_url?: string;
  description?: string;
};

const HOSTING_POSTS_URL = "https://media.moviekitonga.com/api/posts.php";

function toSlug(val: unknown): string {
  return String(val ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getList(raw: unknown): MovieItem[] {
  if (Array.isArray(raw)) {
    return raw.filter((x): x is MovieItem => Boolean(x && typeof x === "object"));
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.posts)) {
      return obj.posts.filter((x): x is MovieItem =>
        Boolean(x && typeof x === "object")
      );
    }
    if (Array.isArray(obj.movies)) {
      return obj.movies.filter((x): x is MovieItem =>
        Boolean(x && typeof x === "object")
      );
    }
  }
  return [];
}

function getVideoSrc(item: MovieItem): string {
  const keys = [
    "download_url",
    "video_url",
    "stream_url",
    "mp4_url",
    "file_url",
    "episode_url",
    "url",
    "src",
  ];
  for (const key of keys) {
    const v = item[key];
    if (typeof v === "string" && v.trim().length > 0) {
      return v.trim();
    }
  }
  return "";
}

function MovieViewContent() {
  const params = useParams<{ slug?: string }>();
  const rawSlug = params?.slug ? decodeURIComponent(String(params.slug)) : "";

  const [movie, setMovie] = useState<MovieItem | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (
        (e.ctrlKey || e.metaKey) &&
        (k === "c" || k === "u" || k === "s" || k === "x")
      ) {
        e.preventDefault();
      }
      if (e.key === "F12") {
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadFromHost() {
      setLoading(true);
      const target = toSlug(rawSlug);
      let items: MovieItem[] = [];

      try {
        const res = await fetch(HOSTING_POSTS_URL, { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          items = getList(json);
        }
      } catch {
        // Hakuna data iliyopatikana
      }

      const found =
        items.find((entry) => {
          const sSlug = entry.slug ? toSlug(entry.slug) : "";
          const sId = entry.id !== undefined ? toSlug(entry.id) : "";
          const sTitle = entry.title ? toSlug(entry.title) : "";
          return (
            (sSlug && sSlug === target) ||
            (sId && sId === target) ||
            (sTitle && sTitle === target) ||
            String(entry.id ?? "") === rawSlug
          );
        }) || null;

      if (mounted) {
        setMovie(found);
        setLoading(false);
      }
    }

    loadFromHost();
    return () => {
      mounted = false;
    };
  }, [rawSlug]);

  const title = String(movie?.title || "MOVIE KITONGA");
  const category = String(movie?.category || "Single movie");
  const description = String(movie?.description || "");
  const poster = String(movie?.thumbnail_url || "");
  const videoSrc = movie ? getVideoSrc(movie) : "";

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      style={{
        minHeight: "100vh",
        background: "#090d16",
        color: "#f8fafc",
        userSelect: "none",
        WebkitUserSelect: "none",
      }}
    >
      <main style={{ maxWidth: "920px", margin: "0 auto", padding: "24px 16px" }}>
        <div style={{ marginBottom: "16px" }}>
          <Link
            href="/"
            style={{ color: "#93c5fd", textDecoration: "none", fontWeight: 600 }}
          >
            ← Rudi Mwanzo
          </Link>
        </div>

        {loading ? (
          <div style={{ padding: "24px 0", color: "#cbd5e1" }}>
            Inapakia maelezo ya filamu...
          </div>
        ) : !movie ? (
          <div
            style={{
              padding: "24px",
              borderRadius: "12px",
              background: "#111827",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <h1 style={{ fontSize: "1.4rem", marginBottom: "8px" }}>
              Filamu haikupatikana
            </h1>
            <p style={{ color: "#94a3b8" }}>
              Hatukuweza kupata filamu yenye anwani: {rawSlug}
            </p>
          </div>
        ) : (
          <article>
            <h1 style={{ fontSize: "1.75rem", fontWeight: 700, marginBottom: "6px" }}>
              {title}
            </h1>
            <p style={{ color: "#94a3b8", marginBottom: "16px" }}>{category}</p>

            {videoSrc ? (
              <div
                onContextMenu={(e) => e.preventDefault()}
                style={{
                  borderRadius: "12px",
                  overflow: "hidden",
                  background: "#000",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
              >
                <video
                  src={videoSrc}
                  poster={poster || undefined}
                  controls
                  playsInline
                  preload="metadata"
                  disablePictureInPicture
                  controlsList="nodownload noremoteplayback"
                  onContextMenu={(e) => e.preventDefault()}
                  style={{
                    width: "100%",
                    maxHeight: "520px",
                    display: "block",
                    background: "#000",
                  }}
                />
              </div>
            ) : poster ? (
              <img
                src={poster}
                alt={title}
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                style={{
                  width: "100%",
                  maxHeight: "460px",
                  objectFit: "cover",
                  borderRadius: "12px",
                  display: "block",
                }}
              />
            ) : null}

            {description ? (
              <p
                style={{
                  marginTop: "18px",
                  color: "#e2e8f0",
                  lineHeight: 1.65,
                  whiteSpace: "pre-line",
                }}
              >
                {description}
              </p>
            ) : null}
          </article>
        )}
      </main>
    </div>
  );
}

export default function MoviePage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            minHeight: "100vh",
            background: "#090d16",
            color: "#cbd5e1",
            padding: "24px",
          }}
        >
          Inapakia filamu...
        </div>
      }
    >
      <MovieViewContent />
    </Suspense>
  );
}
