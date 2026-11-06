// @vitest-environment jsdom
import type { RawJson } from "@pond/schema/raw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/features/saves/state/pool";
import type { Save } from "@/features/saves/types";
import { ensureRawJson } from "./raw-json";

function rawJson(handle: string): RawJson {
  return {
    capture: {
      id: "raw-json-test",
      source: "twitter",
      url: "https://x.com/example/status/1",
      author: { name: "Sophia", handle },
      media: [{ url: "https://video.twimg.com/video.mp4", type: "video" }],
    },
    extractorId: "twitter-bookmark-seed",
    extractedAt: "2026-11-03T07:22:28.771Z",
  };
}

function save(id: string, raw: RawJson): Save {
  return {
    id,
    source: "twitter",
    sourceId: id,
    url: "https://x.com/example/status/1",
    title: "mood",
    description: null,
    author: null,
    notes: null,
    mediaUrl: "https://video.twimg.com/video.mp4",
    mediaType: "video",
    files: [],
    tags: [],
    savedAt: 0,
    createdAt: 0,
    deletedAt: null,
    rawJson: raw,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ensureRawJson", () => {
  it("retries after the pool gains the Save instead of dropping the full capture", async () => {
    const id = "raw-json-retry";
    const full = rawJson("br1dgetqueen");
    const queries: string[] = [];
    vi.stubGlobal("pond", {
      query: async (name: string) => {
        queries.push(name);
        return { rawJson: full };
      },
    });

    await ensureRawJson(id);
    expect(queries).toEqual(["saves.rawJson"]);
    expect(pool.get(id)).toBeUndefined();

    pool.upsert(
      save(id, { ...full, capture: { ...full.capture, author: {} } }),
    );
    await ensureRawJson(id);

    expect(queries).toEqual(["saves.rawJson", "saves.rawJson"]);
    expect(pool.get(id)?.rawJson?.capture.author?.handle).toBe("br1dgetqueen");
  });
});
