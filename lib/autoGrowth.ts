export interface AutoEngagementOptions {
  postedAt?: string | number; // ISO date au timestamp ya muda uliopost
  viewIntervalMs?: number;    // chaguo-msingi: sekunde 5
  likeIntervalMs?: number;    // chaguo-msingi: sekunde 12
  syncIntervalMs?: number;    // chaguo-msingi: sekunde 30
}

export function startWorldAutoEngagement(
  movieId: string,
  onUpdate: (views: number, likes: number) => void,
  options: AutoEngagementOptions = {}
) {
  const id = String(movieId || "").trim().toLowerCase();
  if (!id || typeof window === "undefined") return () => {};

  const viewIntervalMs = options.viewIntervalMs ?? 5_000;
  const likeIntervalMs = options.likeIntervalMs ?? 12_000;
  const syncIntervalMs = options.syncIntervalMs ?? 30_000;

  let cancelled = false;
  let serverViews = 0;
  let serverLikes = 0;
  let localViews = 0;
  let localLikes = 0;

  const emit = () => {
    if (cancelled) return;
    onUpdate(
      Math.max(0, serverViews + localViews),
      Math.max(0, serverLikes + localLikes)
    );
  };

  async function syncGet() {
    try {
      const res = await fetch(`/api/views?movieId=${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { views?: number; likes?: number };
      serverViews = Math.max(0, Number(data.views ?? 0) || 0);
      serverLikes = Math.max(0, Number(data.likes ?? 0) || 0);
      localViews = 0;
      localLikes = 0;
      emit();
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
      serverViews = Math.max(0, Number(data.views ?? serverViews) || 0);
      serverLikes = Math.max(0, Number(data.likes ?? serverLikes) || 0);
      localViews = 0;
      localLikes = 0;
      emit();
    } catch {
      // Kama mtandao/KV umechelewa, endelea kupandisha taratibu kwenye UI
      if (action === "auto_view") localViews += 1;
      if (action === "auto_like") localLikes += 1;
      emit();
    }
  }

  // Anza na 0 mara moja kabla ya majibu ya API
  emit();
  syncGet();

  const viewTimer = window.setInterval(() => pulse("auto_view"), viewIntervalMs);
  const likeTimer = window.setInterval(() => pulse("auto_like"), likeIntervalMs);
  const syncTimer = window.setInterval(syncGet, syncIntervalMs);

  return () => {
    cancelled = true;
    window.clearInterval(viewTimer);
    window.clearInterval(likeTimer);
    window.clearInterval(syncTimer);
  };
}
