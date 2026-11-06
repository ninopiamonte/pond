// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { clearEmbeddings, setEmbedding } from "./embedding-store";

afterEach(() => {
  clearEmbeddings();
  vi.unstubAllGlobals();
});

describe("setEmbedding", () => {
  it("waits for the database write before the task completes", async () => {
    let finish: ((value: { ok: true }) => void) | undefined;
    const query = vi.fn(
      () =>
        new Promise<{ ok: true }>((resolve) => {
          finish = resolve;
        }),
    );
    vi.stubGlobal("pond", { query });

    const pending = setEmbedding(
      "embedding-wait",
      Float32Array.from([0.5, 0.25]),
      "test-model",
    );
    expect(query).toHaveBeenCalledWith("saves.setEmbedding", {
      id: "embedding-wait",
      embedding: [0.5, 0.25],
      embeddingModel: "test-model",
    });

    finish?.({ ok: true });
    await expect(pending).resolves.toBeUndefined();
  });

  it("rejects instead of leaving a missing Save looking complete", async () => {
    vi.stubGlobal("pond", {
      query: async () => ({ ok: false, error: "Save not found." }),
    });

    await expect(
      setEmbedding("embedding-missing", Float32Array.from([0.1]), "test-model"),
    ).rejects.toThrow("Save not found.");
  });
});
