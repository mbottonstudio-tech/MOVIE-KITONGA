"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";

type MovieItem = {
  id: string | number;
  title: string;
  category?: string;
  year?: string | number;
  access?: string;
  price?: string;
  description?: string;
  videoUrl?: string;
  teaserUrl?: string;
  embedUrl?: string;
  poster?: string;
  status?: string;
};

const R2_PUBLIC_BASE = "https://pub-3d52ab6bb2054a93938d8590a1bcf64b.r2.dev";

function slugifyTitle(title: string): string {
  return (
    String(title || "movie")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "movie"
  );
}

function makeMovieSlug(movie: { id?: string | number; title?: string }): string {
  const base = slugifyTitle(movie.title || "movie");
  const idPart =
    movie.id !== undefined && movie.id !== null ? String(movie.id).trim() : "";
  return idPart ? `${base}--${encodeURIComponent(idPart)}` : base;
}

function matchesMovieSlug(
  movie: { id?: string | number; title?: string },
  rawSlug: string
): boolean {
  const decoded = decodeURIComponent(String(rawSlug || "")).trim().toLowerCase();
  if (!decoded) return false;

  const fullSlug = makeMovieSlug(movie).toLowerCase();
  const baseSlug = slugifyTitle(movie.title || "movie").toLowerCase();
  const idStr =
    movie.id !== undefined && movie.id !== null
      ? String(movie.id).toLowerCase()
      : "";

  if (
    decoded === fullSlug ||
    decoded === baseSlug ||
    (idStr && decoded === idStr)
  ) {
    return true;
  }

  const parts = decoded.split("--");
  const trailingId = parts.length > 1 ? parts[parts.length - 1] : "";
  return Boolean(idStr && trailingId === idStr);
}

function resolveMediaUrl(raw?: string): string {
  const candidate = (raw || "").trim();
  if (!candidate) return "";
  if (
    candidate.startsWith("/") ||
    candidate.startsWith("http://") ||
    candidate.startsWith("https://")
  ) {
    return candidate.replace(/#/g, "%23");
  }
  const cleanKey = candidate.replace(/^\/+/, "");
  return `${R2_PUBLIC_BASE}/${cleanKey.replace(/#/g, "%23")}`;
}

function MovieDetailContent() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "";

  const [movie, setMovie] = useState<MovieItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"MAIN" | "TEASER">("MAIN");

  useEffect(() => {
    let active = true;

    async function loadMovie() {
      setLoading(true);
      try {
        const res = await fetch("/api/posts", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          const list: MovieItem[] = Array.isArray(data)
            ? data
            : Array.isArray(data?.posts)
            ? data.posts
            : Array.isArray(data?.movies)
            ? data.movies
            : [];

          const published = list.filter((item) => {
            const st = String(item.status || "PUBLISHED").toUpperCase();
            return st !== "PRIVATE" && st !== "DRAFT";
          });

          const found =
            published.find((item) => matchesMovieSlug(item, slug)) || null;

          if (active) {
            setMovie(found);
            if (
              found &&
              String(found.access || "").toLowerCase() === "vip" &&
              found.teaserUrl
            ) {
              setMode("TEASER");
            } else {
              setMode("MAIN");
            }
          }
        }
      } catch {
        if (active) setMovie(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    if (slug) {
      loadMovie();
    } else {
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (movie?.title) {
      document.title = `${movie.title} — MOVIE KITONGA`;
    }
  }, [movie]);

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-200 flex items-center justify-center p-4 text-xs">
        Inapakia taarifa za movie...
      </div>
    );
  }

  if (!movie) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-200 flex flex-col items-center justify-center gap-3 p-4 text-center">
        <p className="text-sm font-bold">Movie haikupatikana.</p>
        <a
          href="/"
          className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-extrabold text-black hover:bg-amber-400"
        >
          Rudi Mwanzo
        </a>
      </div>
    );
  }

  const isVip = ["vip", "paid"].includes(
    String(movie.access || "Free").toLowerCase()
  );
  const videoRaw =
    isVip && mode === "TEASER"
      ? movie.teaserUrl || ""
      : mode === "TEASER" && movie.teaserUrl
      ? movie.teaserUrl
      : movie.videoUrl || movie.embedUrl || "";
  const videoSrc = resolveMediaUrl(videoRaw);
  const posterSrc = resolveMediaUrl(movie.poster);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 px-3 py-5">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <a
            href="/"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-amber-400 hover:bg-zinc-800"
          >
            ← MOVIE KITONGA
          </a>
          <span className="rounded-md bg-amber-500/15 border border-amber-500/40 px-2.5 py-1 text-[11px] font-bold text-amber-300">
            {movie.category || "Single movie"}{" "}
            {movie.year ? `· ${movie.year}` : ""}
          </span>
        </div>

        <h1 className="text-lg sm:text-2xl font-black text-white">
          {movie.title}
        </h1>

        <div className="aspect-video w-full overflow-hidden rounded-2xl border border-zinc-800 bg-black">
          {videoSrc ? (
            <video
              src={videoSrc}
              poster={posterSrc || undefined}
              controls
              playsInline
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center p-4 text-xs text-zinc-400">
              {isVip ? "Maudhui haya ni ya VIP." : "Hakuna video iliyowekwa."}
            </div>
          )}
        </div>

        {movie.teaserUrl && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode("TEASER")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                mode === "TEASER"
                  ? "bg-amber-500 text-black"
                  : "bg-zinc-800 text-zinc-200"
              }`}
            >
              Teaser
            </button>
            {!isVip && (
              <button
                type="button"
                onClick={() => setMode("MAIN")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  mode === "MAIN"
                    ? "bg-amber-500 text-black"
                    : "bg-zinc-800 text-zinc-200"
                }`}
              >
                Full Video
              </button>
            )}
          </div>
        )}

        {movie.description && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-1">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
              Maelezo
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-zinc-300">
              {movie.description}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function MovieDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 text-zinc-200 flex items-center justify-center p-4 text-xs">
          Inapakia taarifa za movie...
        </div>
      }
    >
      <MovieDetailContent />
    </Suspense>
  );
}
