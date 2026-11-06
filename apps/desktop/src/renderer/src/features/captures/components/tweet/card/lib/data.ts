export type {
  TweetCardAuthor,
  TweetCardData,
  TweetCardLink,
  TweetCardMedia,
  TweetCardMetrics,
} from "@shared/tweet-card";

/** Live playback state for the viewer; the screenshot renderer leaves it undefined. */
export interface TweetCardPlayback {
  activeIndex: number | null;
  onPlay: (index: number) => void;
  onError?: () => void;
}
