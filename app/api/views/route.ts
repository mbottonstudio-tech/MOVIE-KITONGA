function getKV(req: NextRequest): KVNamespaceLike | undefined {
  try {
    const ctx = getCloudflareContext({ async: false }) as unknown as {
      env?: Record<string, unknown>;
    };
    const kv =
      ctx?.env?.MOVIE_KITONGA_KV ||
      ctx?.env?.VIEWS_KV ||
      ctx?.env?.ENGAGEMENT_KV;
    if (kv) return kv as KVNamespaceLike;
  } catch {}

  const env = (req as unknown as { env?: Record<string, unknown> }).env;
  const g = globalThis as unknown as Record<string, unknown>;
  return (
    env?.MOVIE_KITONGA_KV ||
    env?.VIEWS_KV ||
    env?.ENGAGEMENT_KV ||
    g?.MOVIE_KITONGA_KV ||
    g?.VIEWS_KV
  ) as KVNamespaceLike | undefined;
}
