import { useHotkey } from "@tanstack/react-hotkeys";
import {
  type RefObject,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { StoredFileContent } from "@/features/saves/components/viewers/file-viewer";
import {
  MediaViewerFrame,
  type ViewerNav,
} from "@/features/saves/components/viewers/media-viewer";
import {
  type MediaSlide,
  Slide,
} from "@/features/saves/components/viewers/media-viewer/slide";
import { TwitterPostViewer } from "@/features/saves/components/viewers/twitter-post-viewer";
import type { ViewerNavigation } from "@/features/saves/components/viewers/viewer-toolbar-groups";
import {
  type ChapterCue,
  chaptersForSave,
} from "@/features/saves/lib/media/chapters-vtt";
import { liveTwitterPost } from "@/features/saves/lib/media/live-twitter-post";
import {
  hasVideoFile,
  needsVideoDownload,
} from "@/features/saves/lib/media/video-download";
import {
  buildViewerItems,
  type ViewerItem,
} from "@/features/saves/lib/media/viewer-item";
import { ensureRawJson } from "@/features/saves/lib/raw-json";
import { openSave } from "@/features/saves/lib/save-nav";
import type { Save } from "@/features/saves/types";
import { useResolvedTheme } from "@/shared/hooks/use-resolved-theme";
import { bindingKeys, useShortcutBindings } from "@/shared/lib/shortcuts";
import { usePrefs } from "@/shared/state/prefs";
import { VideoDownload } from "./video-download";

interface SaveViewerProps {
  save: Save;
  onNavigate?: (id: string) => void;
  onActiveFileIndexChange?: (fileIndex: number | null) => void;
  navRef?: RefObject<ViewerNav | null>;
  showControls?: boolean;
}

interface ViewerItemContentProps {
  save: Save;
  item: ViewerItem;
  active: boolean;
  navigation?: ViewerNavigation;
  onNavigate?: (id: string) => void;
  chapters?: ChapterCue[];
}

function mediaSlideFor(save: Save, item: ViewerItem): MediaSlide {
  const file = save.files[item.fileIndex];
  return {
    src: item.url,
    fileIndex: item.fileIndex,
    isVideo: item.capability.surface === "temporal",
    generated:
      item.capability.surface === "raster" &&
      item.capability.source === "generated",
    isAnimation:
      file?.mimeType === "image/gif" || /\.gif$/i.test(file?.path ?? ""),
    posterUrl: item.posterUrl,
    width: file?.width ?? save.width ?? undefined,
    height: file?.height ?? save.height ?? undefined,
  };
}

function ViewerItemContent({
  save,
  item,
  active,
  navigation,
  onNavigate,
  chapters,
}: ViewerItemContentProps) {
  const file = save.files[item.fileIndex];
  if (!file) return null;

  if (
    item.capability.surface === "raster" ||
    item.capability.surface === "temporal"
  ) {
    const slide = mediaSlideFor(save, item);
    return (
      <Slide
        slide={slide}
        save={save}
        active={active}
        inView
        onNavigate={onNavigate}
        title={save.title}
        artist={save.author}
        chapters={chapters}
        slideNavigation={navigation}
      />
    );
  }

  return (
    <Suspense fallback={<div role="status">Loading preview</div>}>
      <StoredFileContent
        save={save}
        file={file}
        fileIndex={item.fileIndex}
        url={item.url}
        active={active}
        navigation={navigation}
        viewerKind={item.capability.kind}
      />
    </Suspense>
  );
}

export function SaveViewer({
  save,
  onNavigate = openSave,
  onActiveFileIndexChange,
  navRef,
  showControls = true,
}: SaveViewerProps) {
  const theme = useResolvedTheme();
  const shortcuts = useShortcutBindings();
  const [viewerPrefs, , viewerPrefsLoaded] = usePrefs("viewer");
  const liveImages = viewerPrefs.twitterLiveImages;
  const liveText = viewerPrefs.twitterLiveText;
  const live = useMemo(
    () => liveTwitterPost(save, { images: liveImages, text: liveText }),
    [save, liveImages, liveText],
  );
  const liveKey = `${save.id}:${viewerPrefs.videoPostView}`;
  const [failedLiveKey, setFailedLiveKey] = useState<string | null>(null);
  const liveView =
    viewerPrefsLoaded &&
    viewerPrefs.videoPostView === "live" &&
    live !== null &&
    failedLiveKey !== liveKey;

  useEffect(() => {
    const capturedVideo = save.rawJson?.capture?.media?.some(
      (media) => media.type === "video",
    );
    const wantsMore =
      (liveImages || liveText) &&
      save.source === "twitter" &&
      !hasVideoFile(save);
    if (
      save.source === "twitter" &&
      (needsVideoDownload(save) || capturedVideo || wantsMore)
    ) {
      void ensureRawJson(save.id);
    }
  }, [save, liveImages, liveText]);

  const items = useMemo(() => buildViewerItems(save, { theme }), [save, theme]);
  const chapters = useMemo(
    () =>
      items.filter((item) => item.capability.surface === "temporal").length ===
      1
        ? chaptersForSave(save)
        : undefined,
    [items, save],
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const activeIndexRef = useRef(0);
  const boundedIndex = Math.min(activeIndex, Math.max(0, items.length - 1));
  const activeItem = items[boundedIndex];
  const activeFile = activeItem ? save.files[activeItem.fileIndex] : undefined;

  useEffect(() => {
    activeIndexRef.current = boundedIndex;
    if (activeIndex !== boundedIndex) setActiveIndex(boundedIndex);
  }, [activeIndex, boundedIndex]);

  const step = useCallback(
    (delta: number): boolean => {
      const current = Math.min(
        activeIndexRef.current,
        Math.max(0, items.length - 1),
      );
      const next = Math.min(items.length - 1, Math.max(0, current + delta));
      if (items.length === 0 || next === current) return false;
      activeIndexRef.current = next;
      setActiveIndex(next);
      return true;
    },
    [items.length],
  );

  const navigation = useMemo<ViewerNavigation | undefined>(
    () =>
      items.length > 1
        ? {
            index: boundedIndex,
            count: items.length,
            onPrevious: () => step(-1),
            onNext: () => step(1),
          }
        : undefined,
    [boundedIndex, items.length, step],
  );

  const slideHotkeysEnabled =
    items.length > 1 &&
    activeItem?.capability.surface !== "temporal" &&
    !(
      activeFile?.mimeType === "image/gif" ||
      /\.gif$/i.test(activeFile?.path ?? "")
    );
  useHotkey(
    bindingKeys(shortcuts, "viewer.prev-slide"),
    (event) => {
      event.preventDefault();
      step(-1);
    },
    {
      preventDefault: false,
      ignoreInputs: true,
      conflictBehavior: "allow",
      enabled: slideHotkeysEnabled,
    },
  );
  useHotkey(
    bindingKeys(shortcuts, "viewer.next-slide"),
    (event) => {
      event.preventDefault();
      step(1);
    },
    {
      preventDefault: false,
      ignoreInputs: true,
      conflictBehavior: "allow",
      enabled: slideHotkeysEnabled,
    },
  );

  useEffect(() => {
    onActiveFileIndexChange?.(
      liveView ? (live?.posterIndex ?? null) : (activeItem?.fileIndex ?? null),
    );
  }, [
    activeItem?.fileIndex,
    live?.posterIndex,
    liveView,
    onActiveFileIndexChange,
  ]);

  useEffect(() => {
    if (!navRef) return;
    navRef.current = liveView ? { step: () => false } : { step };
    return () => {
      navRef.current = null;
    };
  }, [liveView, navRef, step]);

  const downloadable = needsVideoDownload(save);
  if (liveView && live) {
    return (
      <TwitterPostViewer
        save={save}
        post={live}
        showControls={showControls}
        onUnavailable={() => setFailedLiveKey(liveKey)}
      />
    );
  }
  if (!activeItem && !downloadable) return null;

  return (
    <MediaViewerFrame showControls={showControls}>
      {activeItem ? (
        <ViewerItemContent
          key={activeItem.key}
          save={save}
          item={activeItem}
          active
          navigation={navigation}
          onNavigate={onNavigate}
          chapters={chapters}
        />
      ) : null}
      {downloadable ? <VideoDownload key={save.id} save={save} /> : null}
    </MediaViewerFrame>
  );
}
