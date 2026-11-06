import { describe, expect, it } from "vitest";
import type { DownloadRow } from "@/features/downloads/lib/status-feed";
import { failureReasons } from ".";

function row(
  status: DownloadRow["status"],
  extras: Partial<DownloadRow> = {},
): DownloadRow {
  return {
    id: status,
    saveId: status,
    name: status,
    url: "https://example.com",
    source: "twitter",
    status,
    stage: null,
    op: null,
    progress: null,
    attempts: 0,
    error: null,
    ts: 0,
    durationMs: null,
    live: true,
    ...extras,
  };
}

describe("failureReasons", () => {
  it("names the common reasons, largest group first", () => {
    expect(
      failureReasons([
        row("failed", { error: "Rate limited" }),
        row("dead", { error: "Rate limited" }),
        row("failed", { error: "Timed out" }),
      ]),
    ).toEqual(["Rate limited", "Timed out"]);
  });

  it("falls back when no reason was recorded", () => {
    expect(failureReasons([row("failed")])).toEqual(["No reason recorded"]);
  });
});
