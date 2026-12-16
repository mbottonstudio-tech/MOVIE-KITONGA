function getPlayableSource(movie: MovieRecord): string {
  const priorityKeys = [
    "download_url",
    "video_url",
    "stream_url",
    "mp4_url",
    "file_url",
    "episode_url",
    "url",
    "src",
  ];

  for (const key of priorityKeys) {
    const val = movie[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }

  for (const val of Object.values(movie)) {
    if (
      typeof val === "string" &&
      /^https?:\/\/.+/i.test(val.trim()) &&
      /\.(mp4|m3u8|webm|mov|mkv)(\?.*)?$/i.test(val.trim())
    ) {
      return val.trim();
    }
  }

  return "";
}
