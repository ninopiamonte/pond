import { TWITTER_POST_WIDTH } from "@pond/schema";
import { isPlayableVideoUrl } from "@shared/media-url";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { TweetCard } from "@/features/captures/tweet-card";
import { ViewerHud } from "@/features/saves/components/viewers/hud";
import { MediaViewerFrame } from "@/features/saves/components/viewers/media-viewer";
import { ChromePortal } from "@/features/saves/components/viewers/media-viewer/chrome";
import { ViewerSaveNav } from "@/features/saves/components/viewers/viewer-save-nav";
import type { LiveTwitterPost } from "@/features/saves/lib/media/live-twitter-post";
import type { Save } from "@/features/saves/types";
import { useResolvedTheme } from "@/shared/hooks/use-resolved-theme";
import { usePrefs } from "@/shared/state/prefs";
import { VideoDownload } from "../save-viewer/video-download";
import styles from "./styles.module.css";

interface TwitterPostViewerProps {
  save: Save;
  post: LiveTwitterPost;
  showControls: boolean;
  onUnavailable: () => void;
}

function clampWidth(width: number): number {
  return Math.min(
    TWITTER_POST_WIDTH.max,
    Math.max(TWITTER_POST_WIDTH.min, Math.round(width)),
  );
}

export function TwitterPostViewer({
  save,
  post,
  showControls,
  onUnavailable,
}: TwitterPostViewerProps) {
  const theme = useResolvedTheme();
  const [viewerPrefs, patchViewerPrefs, viewerPrefsLoaded] = usePrefs("viewer");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [draggingWidth, setDraggingWidth] = useState<number | null>(null);
  const drag = useRef<{
    startX: number;
    startWidth: number;
    width: number;
  } | null>(null);
  const width = draggingWidth ?? viewerPrefs.twitterPostWidth;
  /** SAFETY: `--post-width` is a custom property consumed by this module's stylesheet. */
  const shellStyle = { "--post-width": `${width}px` } as CSSProperties;
  const firstVideoIndex =
    post.data.media?.findIndex(
      (media) => media.type === "video" && isPlayableVideoUrl(media.url),
    ) ?? -1;
  const hasVideo =
    post.data.media?.some((media) => media.type === "video") ?? false;
  const streams = firstVideoIndex >= 0;

  useEffect(() => {
    if (
      viewerPrefsLoaded &&
      viewerPrefs.autoplayVideo &&
      activeIndex === null &&
      firstVideoIndex >= 0
    ) {
      setActiveIndex(firstVideoIndex);
    }
  }, [
    activeIndex,
    firstVideoIndex,
    viewerPrefs.autoplayVideo,
    viewerPrefsLoaded,
  ]);

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startWidth = clampWidth(width);
    drag.current = { startX: event.clientX, startWidth, width: startWidth };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingWidth(startWidth);
  };

  const moveResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    state.width = clampWidth(state.startWidth + event.clientX - state.startX);
    setDraggingWidth(state.width);
  };

  const endResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingWidth(null);
    void patchViewerPrefs({ twitterPostWidth: state.width });
  };

  const resizeBy = (delta: number) => {
    void patchViewerPrefs({
      twitterPostWidth: clampWidth(width + delta),
    });
  };

  return (
    <MediaViewerFrame showControls={showControls}>
      <div className={styles.viewport}>
        <div className={styles.cardShell} style={shellStyle}>
          <div className={styles.card}>
            <TweetCard
              data={post.data}
              scheme={theme === "dark" ? "dark" : "light"}
              playback={{
                activeIndex,
                onPlay: setActiveIndex,
                onError: onUnavailable,
              }}
            />
          </div>
          <hr
            className={styles.handle}
            aria-label="Resize X post width"
            aria-orientation="vertical"
            aria-valuemin={TWITTER_POST_WIDTH.min}
            aria-valuemax={TWITTER_POST_WIDTH.max}
            aria-valuenow={Math.round(width)}
            tabIndex={0}
            onPointerDown={startResize}
            onPointerMove={moveResize}
            onPointerUp={endResize}
            onPointerCancel={endResize}
            onDoubleClick={() =>
              void patchViewerPrefs({
                twitterPostWidth: TWITTER_POST_WIDTH.default,
              })
            }
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                resizeBy(-25);
              } else if (event.key === "ArrowRight") {
                event.preventDefault();
                resizeBy(25);
              } else if (event.key === "Home") {
                event.preventDefault();
                void patchViewerPrefs({
                  twitterPostWidth: TWITTER_POST_WIDTH.min,
                });
              } else if (event.key === "End") {
                event.preventDefault();
                void patchViewerPrefs({
                  twitterPostWidth: TWITTER_POST_WIDTH.max,
                });
              }
            }}
          />
        </div>
      </div>
      <ChromePortal slot="top">
        <ViewerHud.Bar
          label="X Post"
          start={<ViewerSaveNav saveId={save.id} />}
        />
      </ChromePortal>
      {hasVideo ? <VideoDownload save={save} streaming={streams} /> : null}
    </MediaViewerFrame>
  );
}
