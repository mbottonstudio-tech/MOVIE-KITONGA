"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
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

type QualityOption = {
  level: number;
  label: string;
};

interface MovieHlsLevel {
  height?: number;
  bitrate?: number;
}

interface MovieHlsInstance {
  loadSource: (url: string) => void;
  attachMedia: (video: HTMLVideoElement) => void;
  destroy: () => void;
  startLoad?: () => void;
  on: (
    event: string,
    cb: (_event: string, data: { levels?: MovieHlsLevel[] }) => void
  ) => void;
  currentLevel: number;
  loadLevel: number;
}

interface MovieHlsConstructor {
  isSupported: () => boolean;
  Events: { MANIFEST_PARSED: string };
  new (config?: Record<string, unknown>): MovieHlsInstance;
}

function getGlobalHls(): MovieHlsConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { Hls?: MovieHlsConstructor };
  return w.Hls;
}

const HOSTING_POSTS_URL = "https://media.moviekitonga.com/api/posts.php";
const PREFERRED_QUALITY_KEY = "movie_kitonga_preferred_quality_v1";

const FALLBACK_QUALITIES: QualityOption[] = [
  { level: -2160, label: "4K" },
  { level: -1080, label: "1080p" },
  { level: -720, label: "720p" },
  { level: -480, label: "480p" },
  { level: -360, label: "360p" },
  { level: -1, label: "Auto" },
];

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function toSlug(val: unknown): string {
  return String(val ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getList(raw: unknown): MovieItem[] {
  if (Array.isArray(raw)) {
    return raw.filter((x): x is MovieItem =>
      Boolean(x && typeof x === "object")
    );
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
    "stream_url",
    "video_url",
    "download_url",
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

function loadSavedQuality(): string {
  if (typeof window === "undefined") return "720p";
  try {
    return localStorage.getItem(PREFERRED_QUALITY_KEY) || "720p";
  } catch {
    return "720p";
  }
}

function saveQuality(label: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PREFERRED_QUALITY_KEY, label);
  } catch {}
}

function MovieViewContent() {
  const params = useParams<{ slug?: string }>();
  const rawSlug = params?.slug ? safeDecode(String(params.slug)) : "";

  const [movie, setMovie] = useState<MovieItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [isBuffering, setIsBuffering] = useState(false);
  const [playerError, setPlayerError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [qualityOptions, setQualityOptions] =
    useState<QualityOption[]>(FALLBACK_QUALITIES);
  const [selectedQualityLabel, setSelectedQualityLabel] =
    useState<string>("720p");
  const [selectedQualityLevel, setSelectedQualityLevel] =
    useState<number>(-720);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<MovieHlsInstance | null>(null);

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
        // Tumia akiba ya ndani ikishindikana
      }

      if (items.length === 0 && typeof window !== "undefined") {
        for (const k of ["movie_kitonga_posts_v1", "posts", "movies"]) {
          try {
            const raw = localStorage.getItem(k);
            if (raw) {
              items = getList(JSON.parse(raw));
              if (items.length > 0) break;
            }
          } catch {}
        }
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

  useEffect(() => {
    const videoEl = videoRef.current;
    setPlayerError("");
    setIsBuffering(false);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const savedLabel = loadSavedQuality();
    setSelectedQualityLabel(savedLabel);

    if (!videoEl || !videoSrc || typeof window === "undefined") {
      setQualityOptions(FALLBACK_QUALITIES);
      return;
    }

    let cancelled = false;
    const isHls = videoSrc.toLowerCase().includes(".m3u8");

    const matchLevel = (levels: MovieHlsLevel[], label: string): number => {
      if (label === "Auto") return -1;
      const targetHeight =
        label === "4K" ? 2160 : Number(label.replace(/[^0-9]/g, ""));
      if (!targetHeight || !levels.length) return -1;

      let bestIdx = -1;
      let bestDiff = Infinity;
      levels.forEach((lvl, idx) => {
        if (typeof lvl.height === "number" && lvl.height > 0) {
          const diff = Math.abs(lvl.height - targetHeight);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestIdx = idx;
          }
        }
      });
      return bestIdx;
    };

    const initHls = (HlsLib: MovieHlsConstructor) => {
      if (cancelled || !videoEl) return;
      videoEl.removeAttribute("src");
      const hls = new HlsLib({
        autoStartLoad: true,
        capLevelToPlayerSize: false,
        maxBufferLength: 20,
        maxMaxBufferLength: 45,
        backBufferLength: 30,
      });
      hlsRef.current = hls;
      hls.loadSource(videoSrc);
      hls.attachMedia(videoEl);

      hls.on(HlsLib.Events.MANIFEST_PARSED, (_, data) => {
        if (cancelled) return;
        const levels = data?.levels || [];
        const opts: QualityOption[] = [];

        levels.forEach((lvl, idx) => {
          const lbl =
            lvl.height && lvl.height >= 2160
              ? "4K"
              : lvl.height
              ? `${lvl.height}p`
              : `${Math.max(100, Math.round((lvl.bitrate || 0) / 1000))}kbps`;
          opts.push({ level: idx, label: lbl });
        });
        opts.push({ level: -1, label: "Auto" });
        setQualityOptions(opts.length > 1 ? opts : FALLBACK_QUALITIES);

        const matched = matchLevel(levels, savedLabel);
        if (matched >= 0) {
          hls.currentLevel = matched;
          hls.loadLevel = matched;
          setSelectedQualityLevel(matched);
        } else {
          hls.currentLevel = -1;
          setSelectedQualityLevel(-1);
        }
      });
    };

    if (isHls) {
      setQualityOptions(FALLBACK_QUALITIES);
      const existingHls = getGlobalHls();
      if (existingHls && existingHls.isSupported()) {
        initHls(existingHls);
      } else if (videoEl.canPlayType("application/vnd.apple.mpegurl")) {
        videoEl.src = videoSrc;
        videoEl.preload = "metadata";
        videoEl.load();
      } else {
        const existing = document.querySelector(
          'script[data-mk-hls="true"]'
        ) as HTMLScriptElement | null;

        const onReady = () => {
          const loadedHls = getGlobalHls();
          if (loadedHls && loadedHls.isSupported()) {
            initHls(loadedHls);
          } else {
            videoEl.src = videoSrc;
            videoEl.preload = "metadata";
            videoEl.load();
          }
        };

        if (existing) {
          existing.addEventListener("load", onReady, { once: true });
        } else {
          const script = document.createElement("script");
          script.src =
            "https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js";
          script.async = true;
          script.dataset.mkHls = "true";
          script.onload = onReady;
          script.onerror = () => {
            if (!cancelled) {
              setPlayerError("Imeshindwa kupakia injini ya video.");
            }
          };
          document.head.appendChild(script);
        }
      }
    } else {
      setQualityOptions(FALLBACK_QUALITIES);
      videoEl.src = videoSrc;
      videoEl.preload = "metadata";
      videoEl.load();
    }

    return () => {
      cancelled = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [videoSrc, reloadNonce]);

  const handleSelectQuality = (opt: QualityOption) => {
    setSelectedQualityLabel(opt.label);
    setSelectedQualityLevel(opt.level);
    saveQuality(opt.label);

    if (hlsRef.current) {
      hlsRef.current.currentLevel = opt.level;
      hlsRef.current.loadLevel = opt.level;
      if (typeof hlsRef.current.startLoad === "function") {
        hlsRef.current.startLoad();
      }
    }

    if (videoRef.current && videoRef.current.paused) {
      videoRef.current.play().catch(() => {});
    }
  };

  const handleRetryPlayback = () => {
    setPlayerError("");
    setIsBuffering(true);
    setReloadNonce((n) => n + 1);
  };

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      style={{
        minHeight: "100vh",
        background: "#090d16",
        color: "#f8fafc",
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
            <h1
              style={{
                fontSize: "1.75rem",
                fontWeight: 700,
                marginBottom: "6px",
              }}
            >
              {title}
            </h1>
            <p style={{ color: "#94a3b8", marginBottom: "16px" }}>{category}</p>

            {videoSrc ? (
              <div style={{ display: "grid", gap: "10px" }}>
                <div
                  onContextMenu={(e) => e.preventDefault()}
                  style={{
                    position: "relative",
                    borderRadius: "12px",
                    overflow: "hidden",
                    background: "#000",
                    border: "1px solid rgba(255,255,255,0.1)",
                  }}
                >
                  <video
                    ref={videoRef}
                    poster={poster || undefined}
                    controls
                    playsInline
                    preload="metadata"
                    disablePictureInPicture
                    controlsList="nodownload noremoteplayback"
                    onWaiting={() => setIsBuffering(true)}
                    onCanPlay={() => setIsBuffering(false)}
                    onPlaying={() => {
                      setIsBuffering(false);
                      setPlayerError("");
                    }}
                    onError={() => {
                      setIsBuffering(false);
                      setPlayerError(
                        "Video imesita au linki haijafunguka vizuri."
                      );
                    }}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{
                      width: "100%",
                      maxHeight: "520px",
                      display: "block",
                      background: "#000",
                    }}
                  />

                  {isBuffering && !playerError && (
                    <div
                      style={{
                        position: "absolute",
                        top: "12px",
                        right: "12px",
                        background: "rgba(0,0,0,0.75)",
                        color: "#fbbf24",
                        padding: "4px 10px",
                        borderRadius: "999px",
                        fontSize: "12px",
                        fontWeight: 700,
                      }}
                    >
                      Inapakia buffer...
                    </div>
                  )}
                </div>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px",
                    borderRadius: "10px",
                    background: "#111827",
                    border: "1px solid rgba(255,255,255,0.08)",
                  }}
                >
                  <span
                    style={{
                      fontSize: "12px",
                      fontWeight: 800,
                      color: "#fbbf24",
                      marginRight: "4px",
                    }}
                  >
                    Ubora:
                  </span>
                  {qualityOptions.map((opt) => {
                    const active =
                      selectedQualityLevel === opt.level ||
                      selectedQualityLabel === opt.label;
                    return (
                      <button
                        key={`${opt.level}-${opt.label}`}
                        type="button"
                        onClick={() => handleSelectQuality(opt)}
                        style={{
                          padding: "5px 10px",
                          borderRadius: "7px",
                          border: active
                            ? "1px solid #f59e0b"
                            : "1px solid rgba(255,255,255,0.14)",
                          background: active ? "#f59e0b" : "#1f2937",
                          color: active ? "#000000" : "#f8fafc",
                          fontSize: "12px",
                          fontWeight: 800,
                          cursor: "pointer",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleRetryPlayback}
                    style={{
                      marginLeft: "auto",
                      padding: "5px 10px",
                      borderRadius: "7px",
                      border: "1px solid rgba(52,211,153,0.4)",
                      background: "rgba(16,185,129,0.15)",
                      color: "#6ee7b7",
                      fontSize: "12px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    ↻ Jaribu Tena
                  </button>
                </div>

                {playerError && (
                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: "8px",
                      background: "rgba(220,38,38,0.16)",
                      border: "1px solid rgba(248,113,113,0.4)",
                      color: "#fecaca",
                      fontSize: "13px",
                    }}
                  >
                    {playerError}
                  </div>
                )}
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
