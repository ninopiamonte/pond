import { describe, expect, it } from "vitest";
import type { Save, SaveFile } from "@/features/saves/types";
import { visualIndexTarget } from "./visual-index";

function file(path: string, kind: string, mimeType: string): SaveFile {
  return { path, kind, mimeType, sha256: "abcdef1234567890", size: 10 };
}

function save(files: SaveFile[]): Save {
  return {
    id: "visual-index",
    source: "twitter",
    sourceId: "visual-index",
    url: "https://x.com/example/status/1",
    title: "Example",
    description: null,
    author: null,
    notes: null,
    mediaUrl: null,
    mediaType: "video",
    files,
    tags: [],
    savedAt: 0,
    createdAt: 0,
    deletedAt: null,
  };
}

describe("visualIndexTarget", () => {
  it("prefers the video poster", () => {
    expect(
      visualIndexTarget(
        save([
          file("tweet-light.png", "tweet_screenshot_light", "image/png"),
          file("poster-1.jpg", "poster", "image/jpeg"),
        ]),
      )?.kind,
    ).toBe("poster");
  });

  it("falls back to the saved screenshot", () => {
    expect(
      visualIndexTarget(
        save([file("tweet-light.png", "tweet_screenshot_light", "image/png")]),
      )?.kind,
    ).toBe("screenshot");
  });

  it("uses a normal image file", () => {
    expect(
      visualIndexTarget(save([file("image.jpg", "image", "image/jpeg")]))?.kind,
    ).toBe("image");
  });

  it("returns null when there is nothing visual to index", () => {
    expect(visualIndexTarget(save([]))).toBeNull();
  });
});
