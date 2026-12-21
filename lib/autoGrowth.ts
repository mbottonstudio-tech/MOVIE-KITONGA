export function startWorldAutoEngagement(
  movieId: string,
  onUpdate: (views: number, likes: number) => void
) {
  const id = String(movieId || "").trim().toLowerCase();
  if (!id || typeof window === "undefined") return () => {};

  let cancelled = false;

  async function syncGet() {
    try {
      const res = await fetch(`/api/views?movieId=${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { views?: number; likes?: number };
      onUpdate(
        Math.max(1, Number(data.views ?? 1) || 1),
        Math.max(0, Number(data.likes ?? 0) || 0)
      );
    } catch {}
  }

  async function pulse(action: "auto_view" | "auto_like") {
    try {
      const res = await fetch("/api/views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ movieId: id, action, delta: 1 }),
        cache: "no-store",
      });
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { views?: number; likes?: number };
      onUpdate(
        Math.max(1, Number(data.views ?? 1) || 1),
        Math.max(0, Number(data.likes ?? 0) || 0)
      );
    } catch {}
  }

  // Soma thamani ya pamoja ya dunia nzima mara moja (inaanzia 1)
  syncGet();

  // Punguza mzigo wa KV writes: +1 auto_view kila dakika 2, +1 auto_like kila dakika 3
  const viewTimer = window.setInterval(() => pulse("auto_view"), 120_000);
  const likeTimer = window.setInterval(() => pulse("auto_like"), 180_000);

  return () => {
    cancelled = true;
    window.clearInterval(viewTimer);
    window.clearInterval(likeTimer);
  };
}
