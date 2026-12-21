export function startEndlessAutoEngagement(
  movieId: string,
  onUpdate: (views: number, likes: number) => void
) {
  const id = String(movieId || "").trim().toLowerCase();
  if (!id || typeof window === "undefined") return () => {};

  let cancelled = false;
  let currentViews = 1;
  let currentLikes = 0;

  async function tick(action: "auto_view" | "auto_like", delta: number) {
    try {
      const res = await fetch("/api/views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ movieId: id, action, delta }),
        cache: "no-store",
      });
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { views?: number; likes?: number };
      currentViews = Math.max(1, Number(data.views ?? currentViews) || 1);
      currentLikes = Math.max(0, Number(data.likes ?? currentLikes) || 0);
      onUpdate(currentViews, currentLikes);
    } catch {}
  }

  // Anza na 1 view mara moja
  fetch(`/api/views?movieId=${encodeURIComponent(id)}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (cancelled || !data) return;
      currentViews = Math.max(1, Number(data.views ?? 1) || 1);
      currentLikes = Math.max(0, Number(data.likes ?? 0) || 0);
      onUpdate(currentViews, currentLikes);
    })
    .catch(() => onUpdate(1, 0));

  // Panda view mdogo mdogo (kila ~25s +1)
  const viewTimer = window.setInterval(() => {
    tick("auto_view", 1);
  }, 25_000);

  // Panda like bila kikomo (kila ~40s +1)
  const likeTimer = window.setInterval(() => {
    tick("auto_like", 1);
  }, 40_000);

  return () => {
    cancelled = true;
    window.clearInterval(viewTimer);
    window.clearInterval(likeTimer);
  };
}
