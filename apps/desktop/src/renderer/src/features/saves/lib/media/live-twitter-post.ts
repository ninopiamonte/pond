import { isPlayableVideoUrl } from "@shared/media-url";
import { POSTER_KIND } from "@shared/save-file-names";
import { buildTweetCardData } from "@shared/tweet-card";
import type { TweetCardData } from "@/features/captures/tweet-card";
import type { Save } from "@/features/saves/types";
import { buildPondUrl, pickAuthorAvatarUrl } from "./url";
import { hasVideoFile } from "./video-download";

export interface LiveTwitterPost {
  data: TweetCardData;
  /** The poster stands in for the post's media in the Save menu while the card is open. */
  posterIndex: number | null;
}

/**
 * Builds the live post only from the full capture. List rows carry `rawSlim`,
 * which drops the author, text, date, and metrics the card needs.
 */
export function liveTwitterPost(save: Save): LiveTwitterPost | null {
  if (save.source !== "twitter" || hasVideoFile(save)) return null;
  const capture = save.rawJson?.capture;
  if (!capture?.author?.handle) return null;

  const built = buildTweetCardData(capture);
  if (!built) return null;
  if (
    !built.text &&
    !built.media?.length &&
    !built.card &&
    !built.quoted &&
    !built.replyTo
  )
    return null;

  const data: TweetCardData = {
    ...built,
    author: { ...built.author },
  };
  if (built.media) data.media = built.media.map((media) => ({ ...media }));

  const avatarUrl = pickAuthorAvatarUrl(save);
  if (avatarUrl) data.author.avatarUrl = avatarUrl;

  const videos = data.media?.filter((media) => media.type === "video") ?? [];
  const fallbackUrl = isPlayableVideoUrl(save.mediaUrl) ? save.mediaUrl : null;
  if (
    videos.length === 1 &&
    !isPlayableVideoUrl(videos[0]?.url) &&
    fallbackUrl
  ) {
    const only = videos[0];
    if (only) only.url = fallbackUrl;
  }

  const posters = save.files.filter((file) => file.kind === POSTER_KIND);
  let videoIndex = 0;
  for (const media of data.media ?? []) {
    if (media.type !== "video") continue;
    const poster = posters[videoIndex] ?? posters[0];
    if (poster) media.posterUrl = buildPondUrl(save.id, poster);
    videoIndex += 1;
  }

  const posterIndex = save.files.findIndex((file) => file.kind === POSTER_KIND);
  return { data, posterIndex: posterIndex >= 0 ? posterIndex : null };
}
