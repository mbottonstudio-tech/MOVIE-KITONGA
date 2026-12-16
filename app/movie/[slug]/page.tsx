"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type MovieRecord = Record<string, unknown> & {
  id?: string | number;
  slug?: string;
  title?: string;
  category?: string;
  download_url?: string;
  video_url?: string;
  stream_url?: string;
  thumbnail_url?: string;
  description?: string;
};

const API_POSTS_ENDPOINT = "/api/posts";
const FALLBACK_POSTS_ENDPOINT = "https://media.moviekitonga.com/api/posts.php";

function toSlug(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function extractMovies(raw: unknown): MovieRecord[] {
  if (Array.isArray(raw)) {
    return raw.filter((item): item is MovieRecord =>
      Boolean(item && typeof item === "object")
    );
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.posts)) {
      return obj.posts.filter((item): item is MovieRecord =>
        Boolean(item && typeof item === "object")
      );
    }
    if (Array.isArray(obj.movies)) {
      return obj.movies.filter((item): item is MovieRecord =>
        Boolean(item && typeof item === "object")
      );
    }
  }
  return [];
}

function getPlayableSource(movie: MovieRecord): string {
  const candidates = [movie.download_url, movie.video_url, movie.stream_url];
  for (const src of candidates) {
    if (typeof src === "string" && src.trim().length > 0) {
      return src.trim();
    }
  }
  return "";
}

function MovieDetailContent() {
  const params = useParams<{ slug?: string }>();
  const rawSlug = params?.slug ? decodeURIComponent(String(params.slug)) : "";

  const [movie, setMovie] = useState<MovieRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (
        (e.ctrlKey || e.metaKey) &&
        (key === "c" || key === "u" || key === "s" || key === "x")
      ) {
        e.preventDefault();
      }
      if (e.key === "F12") {
        e.preventDefault();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadGlobalMovie() {
      setLoading(true);
      const target = toSlug(rawSlug);
      let list: MovieRecord[] = [];

      try {
        const res = await fetch(API_POSTS_ENDPOINT, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          list = extractMovies(data);
        }
      } catch {
        // Endelea kujaribu chanzo cha pili
      }

      if (list.length === 0) {
        try {
          const res = await fetch(FALLBACK_POSTS_ENDPOINT, { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            list = extractMovies(data);
          }
        } catch {
          // Hakuna data iliyopatikana
        }
      }

      const found =
        list.find((item) => {
          const s1 = item.slug ? toSlug(item.slug) : "";
          const s2 = item.id !== undefined ? toSlug(item.id) : "";
          const s3 = item.title ? toSlug(item.title) : "";
          return (
            (s1 && s1 === target) ||
            (s2 && s2 === target) ||
            (s3 && s3 === target) ||
            String(item.id ?? "") === rawSlug
          );
        }) || null;

      if (active) {
        setMovie(found);
        setLoading(false);
      }
    }

    loadGlobalMovie();
    return () => {
      active = false;
    };
  }, [rawSlug]);

  const title = String(movie?.title || "MOVIE KITONGA");
  const category = String(movie?.category || "Single movie");
  const description = String(movie?.description || "");
  const thumbnailUrl = String(movie?.thumbnail_url || "");
  const videoUrl = movie ? getPlayableSource(movie) : "";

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
            style={{
              color: "#93c5fd",
              textDecoration: "none",
              fontWeight: 600,
            }}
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

            {videoUrl ? (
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
                  src={videoUrl}
                  poster={thumbnailUrl || undefined}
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
            ) : thumbnailUrl ? (
              <img
                src={thumbnailUrl}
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

export default function MovieDetailPage() {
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
      <MovieDetailContent />
    </Suspense>
  );
}
