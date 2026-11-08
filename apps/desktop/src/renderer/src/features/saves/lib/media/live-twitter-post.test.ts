import type { RawJson } from "@pond/schema/raw";
import { describe, expect, it } from "vitest";
import type { Save, SaveFile } from "@/features/saves/types";
import { liveTwitterPost } from "./live-twitter-post";

const MP4 =
  "https://video.twimg.com/amplify_video/2117011991944470529/vid/avc1/1024x576/yFig6wOVG04LhbEd.mp4?tag=29";
const POSTER =
  "https://pbs.twimg.com/amplify_video_thumb/2117011991944470529/img/ympgDsyXJDfNDTyF.jpg?name=orig";

function file(path: string, kind: string, mimeType: string): SaveFile {
  return { path, kind, mimeType, sha256: `fixture-${path}`, size: 1 };
}

function capture(mediaUrl = MP4): RawJson {
  return {
    capture: {
      id: "2117012034860523796",
      source: "twitter",
      url: "https://x.com/br1dgetqueen/status/2117012034860523796",
      title: "mood",
      description: "mood https://t.co/lZntqIdg4v",
      author: {
        name: "Sophia",
        handle: "br1dgetqueen",
        avatarUrl: "https://pbs.twimg.com/profile_images/avatar.jpg",
      },
      publishedAt: "2026-11-01T21:52:55.000Z",
      media: [
        {
          url: mediaUrl,
          type: "video",
          posterUrl: POSTER,
          width: 1024,
          height: 576,
          durationSec: 34.48,
        },
      ],
      metrics: { likes: 3770, retweets: 953, bookmarks: 277 },
    },
    extractorId: "twitter-bookmark-seed",
    extractedAt: "2026-11-03T07:22:28.771Z",
  };
}

function twitterSave(overrides: Partial<Save> = {}): Save {
  return {
    id: "live-post",
    source: "twitter",
    sourceId: "2117012034860523796",
    url: "https://x.com/br1dgetqueen/status/2117012034860523796",
    title: "mood",
    description: "mood",
    author: "@br1dgetqueen",
    notes: null,
    mediaUrl: MP4,
    mediaType: "video",
    files: [file("poster-1.jpg", "poster", "image/jpeg")],
    tags: [],
    savedAt: 0,
    createdAt: 0,
    deletedAt: null,
    rawJson: capture(),
    ...overrides,
  };
}

describe("liveTwitterPost", () => {
  it("builds the post and prefers the local poster and avatar", () => {
    const save = twitterSave({
      files: [
        file("avatar.jpg", "avatar", "image/jpeg"),
        file("poster-1.jpg", "poster", "image/jpeg"),
      ],
    });

    const live = liveTwitterPost(save);

    expect(live?.data.author.handle).toBe("br1dgetqueen");
    expect(live?.data.text).toBe("mood");
    expect(live?.data.author.avatarUrl).toContain(
      "pond://live-post/avatar.jpg",
    );
    expect(live?.data.media?.[0]?.posterUrl).toContain(
      "pond://live-post/poster-1.jpg",
    );
    expect(live?.posterIndex).toBe(1);
  });

  it("ignores list-only captures without the author handle", () => {
    const slim = capture();
    slim.capture.author = { avatarUrl: "https://pbs.twimg.com/avatar.jpg" };

    expect(liveTwitterPost(twitterSave({ rawJson: slim }))).toBeNull();
  });

  it("defers to a downloaded local video", () => {
    const save = twitterSave({
      files: [
        file("clip.mp4", "video", "video/mp4"),
        file("poster-1.jpg", "poster", "image/jpeg"),
      ],
    });

    expect(liveTwitterPost(save)).toBeNull();
  });

  it("falls back to the save's media URL when the capture only holds the poster", () => {
    const save = twitterSave({
      rawJson: capture(POSTER),
      mediaUrl: MP4,
    });

    expect(liveTwitterPost(save)?.data.media?.[0]?.url).toBe(MP4);
  });

  it("stays on the screenshot when no MP4 is saved", () => {
    const save = twitterSave({
      mediaUrl: POSTER,
      rawJson: capture(POSTER),
    });

    expect(liveTwitterPost(save)).toBeNull();
  });

  it("keeps image posts on the screenshot by default", () => {
    const image = "https://pbs.twimg.com/media/photo.jpg?name=orig";
    const raw = capture();
    raw.capture.media = [
      { url: image, type: "image", width: 1200, height: 800 },
    ];
    const save = twitterSave({
      mediaType: "image",
      mediaUrl: image,
      files: [file("photo.jpg", "image", "image/jpeg")],
      rawJson: raw,
    });

    expect(liveTwitterPost(save)).toBeNull();
    expect(liveTwitterPost(save, { images: true })?.data.media).toEqual([
      { url: image, type: "image", width: 1200, height: 800 },
    ]);
  });

  it("keeps text posts on the screenshot unless text cards are enabled", () => {
    const raw = capture();
    raw.capture.media = [];
    raw.capture.description = "just words https://t.co/x";
    const save = twitterSave({
      mediaType: null,
      mediaUrl: null,
      files: [],
      rawJson: raw,
    });

    expect(liveTwitterPost(save, { images: true })).toBeNull();
    expect(liveTwitterPost(save, { text: true })?.data.text).toBe("just words");
  });

  it("keeps poster-only videos on the screenshot", () => {
    const save = twitterSave({
      mediaUrl: POSTER,
      rawJson: capture(POSTER),
    });

    expect(liveTwitterPost(save)).toBeNull();
    expect(liveTwitterPost(save, { images: true, text: true })).toBeNull();
  });
});
