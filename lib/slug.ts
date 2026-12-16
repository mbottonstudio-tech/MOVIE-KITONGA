export function slugifyTitle(title: string): string {
  return String(title || "movie")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "movie";
}

export function makeMovieSlug(movie: { id?: string | number; title?: string }): string {
  const base = slugifyTitle(movie.title || "movie");
  const idPart = movie.id !== undefined && movie.id !== null ? String(movie.id).trim() : "";
  return idPart ? `${base}--${encodeURIComponent(idPart)}` : base;
}

export function matchesMovieSlug(
  movie: { id?: string | number; title?: string },
  rawSlug: string
): boolean {
  const decoded = decodeURIComponent(String(rawSlug || "")).trim().toLowerCase();
  if (!decoded) return false;

  const fullSlug = makeMovieSlug(movie).toLowerCase();
  const baseSlug = slugifyTitle(movie.title || "movie").toLowerCase();
  const idStr = movie.id !== undefined && movie.id !== null ? String(movie.id).toLowerCase() : "";

  if (decoded === fullSlug || decoded === baseSlug || (idStr && decoded === idStr)) {
    return true;
  }

  const parts = decoded.split("--");
  const trailingId = parts.length > 1 ? parts[parts.length - 1] : "";
  return Boolean(idStr && trailingId === idStr);
}
