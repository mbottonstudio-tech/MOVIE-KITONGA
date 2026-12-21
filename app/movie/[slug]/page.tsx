import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { matchesMovieSlug, makeMovieSlug } from "@/lib/slug";

type MovieRecord = {
  id: string | number;
  title: string;
  category?: string;
  year?: string | number;
  quality?: string;
  access?: string;
  price?: string;
  description?: string;
  poster?: string;
  videoUrl?: string;
  teaserUrl?: string;
  status?: string;
};

const SITE_URL = "https://moviekitonga.com";

async function getMovies(): Promise<MovieRecord[]> {
  try {
    const res = await fetch(`${SITE_URL}/api/posts`, { cache: "no-store" });
    if (!res.ok) return [];
    const data = (await res.json()) as
      | MovieRecord[]
      | { posts?: MovieRecord[]; movies?: MovieRecord[]; data?: MovieRecord[] };
    const list = Array.isArray(data)
      ? data
      : data.posts || data.movies || data.data || [];
    return list.filter(
      (m) => String(m.status || "PUBLISHED").toUpperCase() !== "PRIVATE"
    );
  } catch {
    return [];
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const movies = await getMovies();
  const movie = movies.find((m) => matchesMovieSlug(m, slug));

  if (!movie) {
    return { title: "Movie Not Found | MOVIE KITONGA" };
  }

  const canonicalSlug = makeMovieSlug(movie);
  const title = `${movie.title} | MOVIE KITONGA`;
  const description =
    movie.description?.trim() ||
    `Angalia ${movie.title} (${movie.category || "Movie"}) kwenye MOVIE KITONGA.`;

  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}/movie/${canonicalSlug}` },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}/movie/${canonicalSlug}`,
      images: movie.poster ? [movie.poster] : undefined,
    },
  };
}

export default async function MoviePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const movies = await getMovies();
  const movie = movies.find((m) => matchesMovieSlug(m, slug));

  if (!movie) notFound();

  const videoSrc = movie.videoUrl || movie.teaserUrl || "";

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/"
          className="text-xs font-bold text-amber-400 hover:underline"
        >
          ← Rudi MOVIE KITONGA
        </Link>
        <span className="text-xs opacity-75">
          {movie.category || "Movie"} • {movie.access || "Free"}
        </span>
      </div>

      <h1 className="text-xl sm:text-2xl font-black">{movie.title}</h1>

      {videoSrc ? (
        <video
          src={videoSrc}
          poster={movie.poster || undefined}
          controls
          playsInline
          className="w-full aspect-video rounded-xl bg-black"
        />
      ) : (
        movie.poster && (
          <img
            src={movie.poster}
            alt={movie.title}
            className="w-full max-h-[480px] object-contain rounded-xl bg-black"
          />
        )
      )}

      {movie.description && (
        <p className="text-sm leading-relaxed opacity-90">
          {movie.description}
        </p>
      )}
    </main>
  );
}
