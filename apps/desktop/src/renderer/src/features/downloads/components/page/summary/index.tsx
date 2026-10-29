import { Button, Tooltip } from "@pond/ui";
import { useState } from "react";
import {
  canRetryDownload,
  retryDownloadRows,
} from "@/features/downloads/components/lib/actions";
import type {
  DownloadRow,
  StatusFilter,
} from "@/features/downloads/lib/status-feed";
import { defaultDownloadFilters } from "@/features/downloads/lib/status-feed/downloads";
import {
  downloadsFilters,
  useDownloadsFilters,
} from "@/features/downloads/state/downloads-filters";
import styles from "./styles.module.css";

interface QueueCounts {
  downloading: number;
  waiting: number;
  failed: number;
  skipped: number;
}

export function countQueue(rows: readonly DownloadRow[]): QueueCounts {
  const counts: QueueCounts = {
    downloading: 0,
    waiting: 0,
    failed: 0,
    skipped: 0,
  };
  for (const row of rows) {
    if (row.status === "running") counts.downloading += 1;
    else if (row.status === "skipped") counts.skipped += 1;
    else if (row.status === "failed" || row.status === "dead")
      counts.failed += 1;
    else counts.waiting += 1;
  }
  return counts;
}

function sameStatuses(
  current: ReadonlySet<StatusFilter>,
  wanted: StatusFilter,
): boolean {
  return current.size === 1 && current.has(wanted);
}

/** Groups failure messages so the notice can say why things stopped, not just that they did. */
export function failureReasons(rows: readonly DownloadRow[]): string[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.status !== "failed" && row.status !== "dead") continue;
    const reason = row.error?.trim() || "No reason recorded";
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([reason, count]) => {
      if (count === 1) return reason;
      const lower = lowerFirst(reason);
      return lower.startsWith("no reason")
        ? `${count} with ${lower}`
        : `${count}× ${lower}`;
    });
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export function DownloadQueueSummary({
  rows,
}: {
  rows: readonly DownloadRow[];
}) {
  const filters = useDownloadsFilters();
  const [retrying, setRetrying] = useState(false);
  const counts = countQueue(rows);
  const failedRows = rows.filter(canRetryDownload);
  const reasons = failureReasons(rows);
  const entries: readonly {
    id: StatusFilter;
    label: string;
    count: number;
  }[] = [
    { id: "active", label: "downloading", count: counts.downloading },
    { id: "waiting", label: "waiting", count: counts.waiting },
    { id: "failed", label: "failed", count: counts.failed },
    { id: "skipped", label: "skipped", count: counts.skipped },
  ];
  const retry = () => {
    setRetrying(true);
    void retryDownloadRows(failedRows).finally(() => setRetrying(false));
  };
  return (
    <div className={styles.root}>
      <p className={styles.counts} role="status">
        {entries.map((entry, index) => {
          const button = (
            <Button
              type="button"
              size="xs"
              variant="text"
              className={styles.count}
              aria-pressed={sameStatuses(filters.statuses, entry.id)}
              data-empty={entry.count === 0 || undefined}
              onClick={() =>
                downloadsFilters.setStatuses(
                  sameStatuses(filters.statuses, entry.id)
                    ? defaultDownloadFilters().statuses
                    : new Set([entry.id]),
                )
              }
            >
              <span className={styles.number}>{entry.count}</span> {entry.label}
            </Button>
          );
          return (
            <span key={entry.id} className={styles.entry}>
              {index > 0 ? <span className={styles.separator}>·</span> : null}
              {entry.id === "waiting" ? (
                <Tooltip
                  label="Pond downloads a few at a time and paces each source, so the rest wait their turn."
                  side="bottom"
                >
                  {button}
                </Tooltip>
              ) : (
                button
              )}
            </span>
          );
        })}
      </p>
      {counts.failed > 0 ? (
        <p className={styles.failure} role="alert">
          {counts.failed === 1
            ? "1 download stopped."
            : `${counts.failed} downloads stopped.`}{" "}
          {reasons.length > 0 ? (
            <span className={styles.reason}>{reasons.join(" · ")}.</span>
          ) : null}{" "}
          <Button
            type="button"
            size="xs"
            variant="text"
            loading={retrying}
            disabled={retrying || failedRows.length === 0}
            onClick={retry}
          >
            Retry failed
          </Button>
        </p>
      ) : null}
    </div>
  );
}
