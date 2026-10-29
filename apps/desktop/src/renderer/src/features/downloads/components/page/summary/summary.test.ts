import { describe, expect, it } from "vitest";
import type { DownloadRow } from "@/features/downloads/lib/status-feed";
import { countQueue, failureReasons } from ".";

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

describe("countQueue", () => {
  it("splits the live queue into beginner-facing buckets", () => {
    expect(
      countQueue([
        row("running"),
        row("waiting"),
        row("parked"),
        row("retrying"),
        row("failed"),
        row("dead"),
        row("skipped"),
      ]),
    ).toEqual({ downloading: 1, waiting: 3, failed: 2, skipped: 1 });
  });
});

describe("failureReasons", () => {
  it("names the common reasons, largest group first", () => {
    expect(
      failureReasons([
        row("failed", { error: "Rate limited" }),
        row("dead", { error: "Rate limited" }),
        row("failed", { error: "Timed out" }),
      ]),
    ).toEqual(["2× rate limited", "Timed out"]);
  });

  it("falls back when no reason was recorded", () => {
    expect(failureReasons([row("failed")])).toEqual(["No reason was recorded"]);
  });
});
