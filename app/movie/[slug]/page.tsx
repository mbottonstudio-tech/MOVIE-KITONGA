import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";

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

async function getSiteOrigin(): Promise<string> {
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") || h.get("host") || "";
    const proto = h.get("x-forwarded-proto") || "https";
    if (host) return `${proto}://${host}`;
  } catch {}
  return "https://moviekitonga.com";
}

async function fetchPublishedMovieBySlug(slug: string): Promise<MovieItem | null> {
  if (!slug) return null;
  try {
    const origin = await getSiteOrigin();
    const res = await fetch(`${origin}/api/posts`, { cache: "no-store" });
    if (!res.ok) return null;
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

    return published.find((item) => matchesMovieSlug(item, slug)) || null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const movie = await fetchPublishedMovieBySlug(slug);

  if (!movie) {
    return {
      title: "Movie haikupatikana — MOVIE KITONGA",
      description: "Angalia filamu, season, simulizi, na cartoon kwenye MOVIE KITONGA.",
    };
  }

  const desc =
    (movie.description || "").trim() ||
    `Tazama ${movie.title}${movie.year ? ` (${movie.year})` : ""} kwenye MOVIE KITONGA.`;
  const poster = resolveMediaUrl(movie.poster);

  return {
    title: `${movie.title} — MOVIE KITONGA`,
    description: desc,
    openGraph: {
      title: `${movie.title} — MOVIE KITONGA`,
      description: desc,
      images: poster ? [poster] : undefined,
    },
  };
}

export default async function MovieDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const movie = await fetchPublishedMovieBySlug(slug);

  if (!movie) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-200 flex flex-col items-center justify-center gap-3 p-4 text-center">
        <p className="text-sm font-bold">Movie haikupatikana.</p>
        <Link
          href="/"
          className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-extrabold text-black hover:bg-amber-400"
        >
          Rudi Mwanzo
        </Link>
      </div>
    );
  }

  const isVip = ["vip", "paid"].includes(
    String(movie.access || "Free").toLowerCase()
  );
  const videoRaw = isVip
    ? movie.teaserUrl || ""
    : movie.videoUrl || movie.embedUrl || movie.teaserUrl || "";
  const videoSrc = resolveMediaUrl(videoRaw);
  const posterSrc = resolveMediaUrl(movie.poster);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 px-3 py-5">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-amber-400 hover:bg-zinc-800"
          >
            ← MOVIE KITONGA
          </Link>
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
