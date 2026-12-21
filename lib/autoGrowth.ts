export interface AutoEngagementOptions {
  postedAt?: string | number; // ISO date au timestamp ya muda uliopost
  viewsPerMinute?: number;    // mwendo wa kupanda views kulingana na postedAt
  likesPerMinute?: number;    // mwendo wa kupanda likes kulingana na postedAt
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
  const viewsPerMinute = options.viewsPerMinute ?? 10;
  const likesPerMinute = options.likesPerMinute ?? 2;

  const startMs =
    options.postedAt !== undefined ? new Date(options.postedAt).getTime() : NaN;

  let cancelled = false;
  let serverViews = 0;
  let serverLikes = 0;
  let localViews = 0;
  let localLikes = 0;

  const getTimeBonus = () => {
    if (!Number.isFinite(startMs)) return { views: 0, likes: 0 };
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
    const views = Math.floor((elapsedSeconds / 60) * viewsPerMinute);
    const likes = Math.floor(
      Math.min(views * 0.35, (elapsedSeconds / 60) * likesPerMinute)
    );
    return { views, likes };
  };

  const emit = () => {
    if (cancelled) return;
    const bonus = getTimeBonus();
    onUpdate(
      Math.max(0, serverViews + localViews + bonus.views),
      Math.max(0, serverLikes + localLikes + bonus.likes)
    );
  };

  async function syncGet() {
    try {
      const postedParam = Number.isFinite(startMs)
        ? `&postedAt=${encodeURIComponent(String(startMs))}`
        : "";
      const res = await fetch(
        `/api/views?movieId=${encodeURIComponent(id)}${postedParam}`,
        { cache: "no-store" }
      );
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
        body: JSON.stringify({
          movieId: id,
          action,
          delta: 1,
          postedAt: Number.isFinite(startMs) ? startMs : undefined,
        }),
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

  // Anza na 0 (au thamani ya muda wa post) mara moja kabla ya majibu ya API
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
