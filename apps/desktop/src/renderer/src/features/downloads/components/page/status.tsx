import { sourceLabel } from "@pond/schema/sources";
import type { DownloadRow } from "@/features/downloads/lib/status-feed";
import { formatPlural } from "@/shared/lib/format";

export type DownloadTableStatus =
  | "progress"
  | "failed"
  | "complete"
  | "paused"
  | "cancelled"
  | "skipped";

const STATUS_LABELS = {
  progress: "In Progress",
  failed: "Failed",
  complete: "Completed",
  paused: "Paused",
  cancelled: "Canceled",
  skipped: "Skipped",
} satisfies Record<DownloadTableStatus, string>;

function isDownloadWaiting(row: DownloadRow): boolean {
  return (
    row.status === "waiting" ||
    row.status === "parked" ||
    row.status === "blocked" ||
    row.status === "retrying"
  );
}

export function isDownloadStopped(row: DownloadRow, paused: boolean): boolean {
  return paused && isDownloadWaiting(row) && !row.interactive;
}

export function isDownloadProcessing(row: DownloadRow): boolean {
  return (
    row.op === "ensure_poster" ||
    row.op === "render_text_cover" ||
    row.op === "finalize"
  );
}

export function downloadTableStatus(
  row: DownloadRow,
  paused: boolean,
): DownloadTableStatus {
  if (row.status === "complete") return "complete";
  if (
    row.status === "failed" ||
    row.status === "blocked" ||
    row.status === "dead"
  )
    return "failed";
  if (row.status === "cancelled") return "cancelled";
  if (row.status === "skipped") return "skipped";
  if (isDownloadStopped(row, paused)) return "paused";
  return "progress";
}

const SKIPPED_HELP = {
  since:
    "Skipped because it's older than this account's import range (Posted Since). Change the range in Sources to bring it in.",
  media:
    "Skipped because its media type is outside this account's import range. Adjust it in Sources.",
  list: "Skipped because it comes from a list this account doesn't import. Adjust it in Sources.",
} satisfies Record<NonNullable<DownloadRow["skipReason"]>, string>;

const SKIPPED_DEFAULT_HELP =
  "Skipped by this account's import range, not by a failure. Adjust the range in Sources to import it.";

/** Plain-language explanation for a row's status, shown beside the label for people new to syncing. */
export function downloadStatusHelp(row: DownloadRow, paused: boolean): string {
  if (row.status === "complete") return "Saved to your Library.";
  if (row.status === "skipped")
    return row.skipReason ? SKIPPED_HELP[row.skipReason] : SKIPPED_DEFAULT_HELP;
  if (row.status === "cancelled") return "You stopped this download.";
  if (row.status === "failed" || row.status === "dead")
    return "Pond couldn't finish this download. Retry it from the row menu.";
  if (row.status === "blocked")
    return "Pond paused this download. It will continue on its own.";
  if (row.status === "parked")
    return `${sourceLabel(row.source)} asked Pond to slow down. This continues automatically when the limit resets.`;
  if (row.status === "retrying")
    return "Pond hit a temporary problem and will try again automatically.";
  if (isDownloadStopped(row, paused))
    return "Downloads are paused. Resume the queue to continue.";
  if (row.status === "running")
    return "Downloading now. Pond works through a few at a time.";
  return "Waiting for a free slot. Pond downloads a few at a time and paces each source, so this starts as soon as an earlier download finishes.";
}

export function downloadStatusLabel(row: DownloadRow, paused: boolean): string {
  if (isDownloadStopped(row, paused)) return "Paused";
  if (row.status === "waiting") return "Waiting";
  if (row.status === "parked") return `Waiting for ${sourceLabel(row.source)}`;
  if (row.status === "retrying") {
    if (row.nextRunAt == null) return "Retrying";
    const seconds = Math.max(
      0,
      Math.ceil((row.nextRunAt - Date.now()) / 1_000),
    );
    if (seconds < 60) return `Retrying in ${seconds}s`;
    const minutes = Math.ceil(seconds / 60);
    if (minutes < 60) return `Retrying in ${minutes}m`;
    return `Retrying in ${Math.ceil(minutes / 60)}h`;
  }
  if (row.status === "dead")
    return `Stopped after ${formatPlural(row.attempts, { one: "attempt", other: "attempts" })}`;
  return STATUS_LABELS[downloadTableStatus(row, paused)];
}
