import type { MetadataRoute } from "next";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { makeMovieSlug } from "@/lib/slug";

export const dynamic = "force-dynamic";

type MovieRecord = {
  id: string | number;
  title: string;
  status?: string;
  updatedAt?: string | number;
  createdAt?: string | number;
};

type KvLike = {
  get: (key: string, type?: "json") => Promise<unknown>;
  list: (options?: { prefix?: string }) => Promise<{ keys: { name: string }[] }>;
};

const SITE_URL = "https://moviekitonga.com";

function extractMovies(payload: unknown): MovieRecord[] {
  if (Array.isArray(payload)) return payload as MovieRecord[];
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    for (const key of ["posts", "movies", "items", "data"]) {
      if (Array.isArray(obj[key])) return obj[key] as MovieRecord[];
    }
  }
  return [];
}

async function getMoviesFromKv(): Promise<MovieRecord[]> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    const env = ctx.env as Record<string, unknown>;
    const kv = (env.MOVIE_KITONGA_KV ||
      env.POSTS_KV ||
      env.VIEWS_KV ||
      env.KV ||
      null) as KvLike | null;
    if (!kv) return [];

    // 1. Key halisi ya machapisho kwenye MOVIE_KITONGA_KV
    for (const key of [
      "movie_kitonga_posts_v1.json",
      "posts:all",
      "movies:all",
      "posts",
      "movies",
    ]) {
      const raw = await kv.get(key, "json").catch(() => null);
      const parsed = extractMovies(raw);
      if (parsed.length > 0) return parsed;
    }

    // 2. Fallback ya prefix
    const results: MovieRecord[] = [];
    const seenIds = new Set<string>();

    for (const prefix of ["post:", "posts:", "movie:", "movies:"]) {
      const listed = await kv.list({ prefix }).catch(() => ({ keys: [] }));
      for (const k of listed.keys) {
        const item = (await kv.get(k.name, "json").catch(() => null)) as MovieRecord | null;
        if (!item || !item.title) continue;
        const dedupeKey = String(item.id ?? k.name);
        if (seenIds.has(dedupeKey)) continue;
        seenIds.add(dedupeKey);
        results.push(item);
      }
      if (results.length > 0) return results;
    }

    return results;
  } catch {
    return [];
  }
}

async function getMoviesFromApi(): Promise<MovieRecord[]> {
  try {
    const res = await fetch(`${SITE_URL}/api/posts`, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return [];
    return extractMovies(await res.json());
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
    },
  ];

  let movies = await getMoviesFromKv();
  if (movies.length === 0) {
    movies = await getMoviesFromApi();
  }

  const seen = new Set<string>([SITE_URL]);

  for (const movie of movies) {
    if (!movie?.title) continue;
    if (String(movie.status || "PUBLISHED").toUpperCase() === "PRIVATE") continue;

    const slug = makeMovieSlug(movie);
    if (!slug) continue;

    const url = `${SITE_URL}/movie/${slug}`;
    if (seen.has(url)) continue;
    seen.add(url);

    const ts = movie.updatedAt ?? movie.createdAt;
    const lastModified = ts ? new Date(ts) : now;

    entries.push({
      url,
      lastModified: Number.isNaN(lastModified.getTime()) ? now : lastModified,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  return entries;
}
