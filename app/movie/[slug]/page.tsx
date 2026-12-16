import Link from "next/link";
import { Suspense } from "react";

export const dynamic = "force-dynamic";

type MovieRecord = Record<string, unknown> & {
  id?: string | number;
  slug?: string;
  title?: string;
  category?: string;
  download_url?: string;
  thumbnail_url?: string;
  description?: string;
};

function toSlug(input: unknown): string {
  return String(input ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function extractList(raw: unknown): MovieRecord[] {
  if (Array.isArray(raw)) {
    return raw.filter((x): x is MovieRecord => Boolean(x && typeof x === "object"));
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.posts)) {
      return obj.posts.filter((x): x is MovieRecord => Boolean(x && typeof x === "object"));
    }
    if (Array.isArray(obj.movies)) {
      return obj.movies.filter((x): x is MovieRecord => Boolean(x && typeof x === "object"));
    }
  }
  return [];
}

async function findMovie(slug: string): Promise<MovieRecord | null> {
  const target = toSlug(slug);
  let items: MovieRecord[] = [];

  try {
    const g = globalThis as Record<string, unknown>;
    const env = (g.env && typeof g.env === "object" ? g.env : g) as Record<string, unknown>;
    const kv = env.MOVIE_KITONGA_KV as
      | { get: (key: string, opts?: { type?: "text" | "json" }) => Promise<unknown> }
      | undefined;
    if (kv && typeof kv.get === "function") {
      const fromKv = await kv.get("movie_kitonga_posts_v1", { type: "json" });
      items = extractList(fromKv);
    }
  } catch {
    // Endelea na chanzo mbadala
  }

  if (items.length === 0) {
    try {
      const res = await fetch("https://media.moviekitonga.com/api/posts.php", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        items = extractList(data);
      }
    } catch {
      // Hakuna data
    }
  }

  return (
    items.find((m) => {
      const mSlug = m.slug ? toSlug(m.slug) : "";
      const mId = m.id !== undefined ? toSlug(m.id) : "";
      const tSlug = m.title ? toSlug(m.title) : "";
      return (
        (mSlug && mSlug === target) ||
        (mId && mId === target) ||
        (tSlug && tSlug === target) ||
        String(m.id ?? "") === slug
      );
    }) || null
  );
}

async function MovieBody({ slugPromise }: { slugPromise: Promise<{ slug: string }> }) {
  const { slug } = await slugPromise;
  const movie = await findMovie(slug);

  if (!movie) {
    return (
      <main style={{ padding: "24px", maxWidth: "820px", margin: "0 auto" }}>
        <Link href="/">← Rudi Mwanzo</Link>
        <h1 style={{ marginTop: "16px" }}>Filamu haikupatikana</h1>
        <p>Hatukuweza kupata filamu yenye anwani: {slug}</p>
      </main>
    );
  }

  const title = String(movie.title || "MOVIE KITONGA");
  const category = String(movie.category || "Single movie");
  const description = String(movie.description || "");
  const thumbnail = String(movie.thumbnail_url || "");
  const videoUrl = String(movie.download_url || "");

  return (
    <main style={{ padding: "24px", maxWidth: "900px", margin: "0 auto" }}>
      <Link href="/">← Rudi Mwanzo</Link>
      <h1 style={{ marginTop: "16px" }}>{title}</h1>
      <p style={{ opacity: 0.8 }}>{category}</p>

      {thumbnail ? (
        <img
          src={thumbnail}
          alt={title}
          style={{
            width: "100%",
            maxHeight: "460px",
            objectFit: "cover",
            borderRadius: "10px",
            marginTop: "12px",
          }}
        />
      ) : null}

      {videoUrl ? (
        <div style={{ marginTop: "18px" }}>
          <video
            src={videoUrl}
            controls
            playsInline
            style={{ width: "100%", borderRadius: "10px", background: "#000" }}
          />
        </div>
      ) : null}

      {description ? (
        <p style={{ marginTop: "16px", whiteSpace: "pre-line", lineHeight: 1.6 }}>
          {description}
        </p>
      ) : null}
    </main>
  );
}

export default function MovieDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div style={{ padding: "24px" }}>Inapakia maelezo ya filamu...</div>}>
      <MovieBody slugPromise={params} />
    </Suspense>
  );
}
