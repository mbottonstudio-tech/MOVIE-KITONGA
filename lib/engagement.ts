useEffect(() => {
  if (typeof window === "undefined" || movies.length === 0) return;

  let cancelled = false;

  const syncAllAutoStats = async () => {
    const entries = await Promise.all(
      movies.map(async (movie) => {
        const id = String(movie.id);
        const stats = await fetchEngagementStats(id);
        return { id, stats };
      })
    );

    if (cancelled) return;

    setViewsMap((prev) => {
      const next = { ...prev };
      for (const { id, stats } of entries) {
        if (stats) {
          next[id] = Math.max(next[id] ?? 1, stats.views);
        }
      }
      return next;
    });

    setLikesMap((prev) => {
      const next = { ...prev };
      for (const { id, stats } of entries) {
        if (stats) {
          next[id] = Math.max(next[id] ?? 0, stats.likes);
        }
      }
      return next;
    });
  };

  syncAllAutoStats();
  const timer = window.setInterval(syncAllAutoStats, 15000);

  return () => {
    cancelled = true;
    window.clearInterval(timer);
  };
}, [movies]);
