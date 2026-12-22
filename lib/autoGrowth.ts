export interface AutoEngagementOptions {
  postedAt?: string | number; // ISO date au timestamp ya muda uliopost
  viewsPerMinute?: number;    // mwendo wa kupanda views kulingana na postedAt
  likesPerMinute?: number;    // mwendo wa kupanda likes kulingana na postedAt
  viewIntervalMs?: number;    // chaguo-msingi: sekunde 5
  likeIntervalMs?: number;    // chaguo-msingi: sekunde 12
  syncIntervalMs?: number;    // chaguo-msingi: sekunde 30
  includeTimeBonus?: boolean; // weka false ikiwa server tayari inahesabu postedAt
}

export function startWorldAutoEngagement(
  movieId: string,
  onUpdate: (views: number, likes: number) => void,
  options: AutoEngagementOptions = {}
) {
  const id = String(movieId || "").trim().toLowerCase();
  if (!id || typeof window === "undefined") return () => {};

  const viewIntervalMs = Math.max(1_000, options.viewIntervalMs ?? 5_000);
  const likeIntervalMs = Math.max(1_000, options.likeIntervalMs ?? 12_000);
  const syncIntervalMs = Math.max(5_000, options.syncIntervalMs ?? 30_000);
  const viewsPerMinute = Math.max(0, options.viewsPerMinute ?? 10);
  const likesPerMinute = Math.max(0, options.likesPerMinute ?? 2);
  const includeTimeBonus = options.includeTimeBonus ?? true;

  const rawStart =
    options.postedAt !== undefined
      ? typeof options.postedAt === "number"
        ? options.postedAt
        : Date.parse(options.postedAt)
      : NaN;
  const startMs = Number.isFinite(rawStart) ? rawStart : NaN;

  let cancelled = false;
  let version = 0;
  let serverViews = 0;
  let serverLikes = 0;
  let pendingViews = 0;
  let pendingLikes = 0;
  let isSyncing = false;

  const getTimeBonus = () => {
    if (!includeTimeBonus || !Number.isFinite(startMs)) {
      return { views: 0, likes: 0 };
    }
    const elapsedMinutes = Math.max(0, (Date.now() - startMs) / 60_000);
    const views = Math.floor(elapsedMinutes * viewsPerMinute);
    const likes = Math.floor(
      Math.min(views * 0.35, elapsedMinutes * likesPerMinute)
    );
    return { views, likes };
  };

  const emit = () => {
    if (cancelled) return;
    const bonus = getTimeBonus();
    onUpdate(
      Math.max(0, serverViews + pendingViews + bonus.views),
      Math.max(0, serverLikes + pendingLikes + bonus.likes)
    );
  };

  async function syncGet() {
    if (cancelled || isSyncing) return;
    if (document.visibilityState === "hidden") return;

    isSyncing = true;
    const reqVersion = ++version;

    try {
      const postedParam = Number.isFinite(startMs)
        ? `&postedAt=${encodeURIComponent(String(startMs))}`
        : "";
      const res = await fetch(
        `/api/views?movieId=${encodeURIComponent(id)}${postedParam}`,
        { cache: "no-store" }
      );
      if (!res.ok || cancelled || reqVersion !== version) return;

      const data = (await res.json()) as {
        views?: number;
        likes?: number;
        displayViews?: number;
        displayLikes?: number;
      };

      const nextViews = Number(data.displayViews ?? data.views ?? serverViews);
      const nextLikes = Number(data.displayLikes ?? data.likes ?? serverLikes);

      if (Number.isFinite(nextViews)) serverViews = Math.max(0, nextViews);
      if (Number.isFinite(nextLikes)) serverLikes = Math.max(0, nextLikes);
      pendingViews = 0;
      pendingLikes = 0;
      emit();
    } catch {
      // Kaa kimya na subiri pulse/sync inayofuata
    } finally {
      isSyncing = false;
    }
  }

  async function pulse(action: "auto_view" | "auto_like") {
    if (cancelled) return;
    if (document.visibilityState === "hidden") return;

    const reqVersion = ++version;
    if (action === "auto_view") pendingViews += 1;
    if (action === "auto_like") pendingLikes += 1;
    emit();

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
      if (!res.ok || cancelled || reqVersion !== version) return;

      const data = (await res.json()) as {
        views?: number;
        likes?: number;
        displayViews?: number;
        displayLikes?: number;
      };

      const nextViews = Number(data.displayViews ?? data.views);
      const nextLikes = Number(data.displayLikes ?? data.likes);

      if (Number.isFinite(nextViews)) serverViews = Math.max(0, nextViews);
      if (Number.isFinite(nextLikes)) serverLikes = Math.max(0, nextLikes);
      pendingViews = 0;
      pendingLikes = 0;
      emit();
    } catch {
      // Acha pendingViews/pendingLikes ziendelee kuonekana hadi syncGet ifanikiwe
    }
  }

  emit();
  void syncGet();

  const viewTimer = window.setInterval(() => void pulse("auto_view"), viewIntervalMs);
  const likeTimer = window.setInterval(() => void pulse("auto_like"), likeIntervalMs);
  const syncTimer = window.setInterval(() => void syncGet(), syncIntervalMs);

  return () => {
    cancelled = true;
    window.clearInterval(viewTimer);
    window.clearInterval(likeTimer);
    window.clearInterval(syncTimer);
  };
}
