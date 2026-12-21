import type { MetadataRoute } from "next";
import { makeMovieSlug } from "@/lib/slug";

type MovieRecord = {
  id: string | number;
  title: string;
  status?: string;
};

const SITE_URL = "https://moviekitonga.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: SITE_URL, lastModified: new Date(), changeFrequency: "daily", priority: 1 },
  ];

  try {
    const res = await fetch(`${SITE_URL}/api/posts`, { cache: "no-store" });
    if (!res.ok) return entries;
    const data = (await res.json()) as
      | MovieRecord[]
      | { posts?: MovieRecord[]; movies?: MovieRecord[]; data?: MovieRecord[] };
    const list = Array.isArray(data)
      ? data
      : data.posts || data.movies || data.data || [];

    for (const movie of list) {
      if (String(movie.status || "PUBLISHED").toUpperCase() === "PRIVATE") continue;
      entries.push({
        url: `${SITE_URL}/movie/${makeMovieSlug(movie)}`,
        lastModified: new Date(),
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  } catch {}

  return entries;
}
