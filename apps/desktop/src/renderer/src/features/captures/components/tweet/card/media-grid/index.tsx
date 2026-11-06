import { IconMediaPlayFill } from "@pond/icons";
import { isPlayableVideoUrl } from "@shared/media-url";
import type { CSSProperties } from "react";
import type {
  TweetCardMedia,
  TweetCardPlayback,
} from "@/features/captures/components/tweet/card/lib/data";
import { formatDuration } from "@/shared/lib/format";
import styles from "./styles.module.css";

/** Twitter caps a tweet at four media tiles; extra items are dropped. */
const MAX_TILES = 4;

/** Twitter's timeline window clamps a single video between 9:16 and 16:9, so wider or taller videos letterbox instead of stretching the card. */
const VIDEO_MIN_RATIO = 9 / 16;
const VIDEO_MAX_RATIO = 16 / 9;

interface MediaGridStyle extends CSSProperties {
  "--tweet-media-ratio": string;
}

function singleRatio(m: TweetCardMedia): string | undefined {
  if (!m.width || !m.height) return undefined;
  if (m.type === "video") {
    const clamped = Math.min(
      VIDEO_MAX_RATIO,
      Math.max(VIDEO_MIN_RATIO, m.width / m.height),
    );
    return String(clamped);
  }
  return `${m.width} / ${m.height}`;
}

export function MediaGrid({
  media,
  compact,
  playback,
}: {
  media: TweetCardMedia[];
  compact?: boolean;
  playback?: TweetCardPlayback;
}) {
  const tiles = media.slice(0, MAX_TILES);
  if (tiles.length === 0) return null;

  const count = tiles.length;
  const single = count === 1 ? tiles[0] : undefined;
  const ratio = single ? singleRatio(single) : undefined;
  const singleVideo = single?.type === "video";
  const style: MediaGridStyle | undefined =
    count === 1 && ratio ? { "--tweet-media-ratio": ratio } : undefined;

  return (
    <div
      className={styles["media-grid"]}
      data-count={count}
      data-compact={compact ? "true" : undefined}
      data-single-video={singleVideo ? "true" : undefined}
      style={style}
    >
      {tiles.map((m, i) => (
        <Tile
          key={m.url}
          media={m}
          index={i}
          count={count}
          playback={playback}
        />
      ))}
    </div>
  );
}

function Tile({
  media,
  index,
  count,
  playback,
}: {
  media: TweetCardMedia;
  index: number;
  count: number;
  playback?: TweetCardPlayback;
}) {
  const src = media.type === "video" ? media.posterUrl : media.url;
  const span = count === 3 && index === 0;
  const active = media.type === "video" && playback?.activeIndex === index;
  const playable =
    media.type === "video" &&
    playback !== undefined &&
    isPlayableVideoUrl(media.url);

  return (
    <div className={styles.tile} data-span={span ? "true" : undefined}>
      {active ? (
        // biome-ignore lint/a11y/useMediaCaption: saved X captures do not include caption tracks.
        <video
          className={styles.video}
          src={media.url}
          poster={media.posterUrl}
          controls
          autoPlay
          playsInline
          onError={playback?.onError}
        />
      ) : (
        <>
          {src ? (
            <img
              src={src}
              alt={media.altText ?? ""}
              className={styles.image}
              draggable={false}
              decoding="sync"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className={styles.placeholder} aria-hidden />
          )}
          {media.type === "video" ? (
            <>
              {playable ? (
                <button
                  type="button"
                  className={styles["play-button"]}
                  aria-label="Play video"
                  onClick={() => playback?.onPlay(index)}
                >
                  <span className={styles["play-badge"]} aria-hidden>
                    <IconMediaPlayFill size={22} />
                  </span>
                </button>
              ) : (
                <span className={styles["play-badge"]} aria-hidden>
                  <IconMediaPlayFill size={22} />
                </span>
              )}
              {media.durationSec !== undefined ? (
                <span className={styles["duration-badge"]}>
                  {formatDuration(media.durationSec)}
                </span>
              ) : null}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
