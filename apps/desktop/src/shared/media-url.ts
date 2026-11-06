export function isPlayableVideoUrl(
  url: string | null | undefined,
): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "video.twimg.com" ||
        parsed.pathname.toLowerCase().endsWith(".mp4"))
    );
  } catch {
    return false;
  }
}
