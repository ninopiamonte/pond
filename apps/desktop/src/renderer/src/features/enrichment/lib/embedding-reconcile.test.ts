import { describe, expect, it } from "vitest";
import { embeddingFixes } from "./embedding-reconcile";

const save = (id: string, embeddingModel: string | null) => ({
  id,
  embeddingModel,
});

describe("embeddingFixes", () => {
  it("restores SQLite models into a stale pool", () => {
    expect(
      embeddingFixes(
        [save("missing-in-pool", null), save("already-current", "model")],
        new Map([
          ["missing-in-pool", "model"],
          ["already-current", "model"],
        ]),
      ),
    ).toEqual({
      clear: [],
      restore: [{ id: "missing-in-pool", model: "model" }],
    });
  });

  it("clears optimistic models that SQLite never stored", () => {
    expect(
      embeddingFixes([save("stale", "model"), save("empty", null)], new Map()),
    ).toEqual({
      clear: ["stale"],
      restore: [],
    });
  });

  it("leaves matching and empty saves alone", () => {
    expect(
      embeddingFixes(
        [save("current", "model"), save("empty", null)],
        new Map([["current", "model"]]),
      ),
    ).toEqual({ clear: [], restore: [] });
  });
});
