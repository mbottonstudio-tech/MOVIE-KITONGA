try {
  const engRes = await fetch("/api/engagement", { cache: "no-store" });
  if (engRes.ok) {
    const engData = await engRes.json();
    const records = engData?.records || {};
    setViewsMap((prev) => {
      const next: Record<string, number> = { ...prev };
      for (const m of finalMovies) {
        const key = String(m.id);
        const serverViews = Number(records?.[key]?.views) || 0;
        const localViews = getSyncedMovieViews(m);
        next[key] = Math.max(serverViews, localViews, next[key] || 0);
      }
      return next;
    });
  }
} catch {}
