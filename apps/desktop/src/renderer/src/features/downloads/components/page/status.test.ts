import { describe, expect, it, vi } from "vitest";
import type { DownloadRow } from "@/features/downloads/lib/status-feed";
import { downloadStatusHelp, downloadStatusLabel } from "./status";

function row(
  status: DownloadRow["status"],
  extras: Partial<DownloadRow> = {},
): DownloadRow {
  return {
    id: status,
    saveId: status,
    name: status,
    url: "https://example.com",
    source: "web",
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

describe("downloadStatusLabel", () => {
  it("uses short table labels", () => {
    expect(downloadStatusLabel(row("waiting"), false)).toBe("Waiting");
    expect(downloadStatusLabel(row("waiting"), true)).toBe("Paused");
    expect(
      downloadStatusLabel(row("waiting", { interactive: true }), true),
    ).toBe("Waiting");
    expect(downloadStatusLabel(row("running"), false)).toBe("In Progress");
    expect(
      downloadStatusLabel(
        row("running", { stage: "Reading page", op: "harvest_metadata" }),
        false,
      ),
    ).toBe("In Progress");
    expect(downloadStatusLabel(row("retrying"), false)).toBe("Retrying");
    vi.spyOn(Date, "now").mockReturnValue(0);
    expect(
      downloadStatusLabel(row("retrying", { nextRunAt: 180_000 }), false),
    ).toBe("Retrying in 3m");
    vi.restoreAllMocks();
    expect(downloadStatusLabel(row("blocked"), false)).toBe("Failed");
    expect(downloadStatusLabel(row("failed"), false)).toBe("Failed");
    expect(downloadStatusLabel(row("dead", { attempts: 1 }), false)).toBe(
      "Failed",
    );
    expect(downloadStatusLabel(row("complete"), false)).toBe("Completed");
    expect(downloadStatusLabel(row("cancelled"), false)).toBe("Canceled");
    expect(downloadStatusLabel(row("skipped"), false)).toBe("Skipped");
  });
});

describe("downloadStatusHelp", () => {
  it("explains waiting as a queue, not a failure", () => {
    expect(downloadStatusHelp(row("waiting"), false)).toMatch(/free slot/);
    expect(downloadStatusHelp(row("waiting"), true)).toMatch(/paused/i);
  });

  it("names the source when it asks Pond to slow down", () => {
    expect(
      downloadStatusHelp(row("parked", { source: "twitter" }), false),
    ).toMatch(/Twitter.*slow down/i);
  });

  it("explains why a save was skipped", () => {
    expect(
      downloadStatusHelp(row("skipped", { skipReason: "since" }), false),
    ).toMatch(/import range/);
    expect(
      downloadStatusHelp(row("skipped", { skipReason: "media" }), false),
    ).toMatch(/media type/);
    expect(
      downloadStatusHelp(row("skipped", { skipReason: "list" }), false),
    ).toMatch(/list/);
    expect(downloadStatusHelp(row("skipped"), false)).toMatch(/import range/);
  });

  it("keeps failures and completions short", () => {
    expect(downloadStatusHelp(row("failed"), false)).toMatch(/Retry/);
    expect(downloadStatusHelp(row("complete"), false)).toBe(
      "Saved to your Library.",
    );
  });
});
