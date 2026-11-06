import { Button } from "@pond/ui";
import { useState } from "react";
import {
  canRetryDownload,
  retryDownloadRows,
} from "@/features/downloads/components/lib/actions";
import type { DownloadRow } from "@/features/downloads/lib/status-feed";
import styles from "./styles.module.css";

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
    .map(([reason]) => reason);
}

export function DownloadQueueSummary({
  rows,
}: {
  rows: readonly DownloadRow[];
}) {
  const [retrying, setRetrying] = useState(false);
  const failedCount = rows.filter(
    (row) => row.status === "failed" || row.status === "dead",
  ).length;
  if (failedCount === 0) return null;
  const retryable = rows.filter(canRetryDownload);
  const reasons = failureReasons(rows);
  const retry = () => {
    setRetrying(true);
    void retryDownloadRows(retryable).finally(() => setRetrying(false));
  };
  return (
    <div className={styles.root}>
      <p className={styles.failure} role="alert">
        {failedCount === 1
          ? "1 download stopped."
          : `${failedCount} downloads stopped.`}{" "}
        {reasons.length > 0 ? (
          <span className={styles.reason}>{reasons.join(" · ")}.</span>
        ) : null}{" "}
        {retryable.length > 0 ? (
          <Button
            type="button"
            size="xs"
            variant="text"
            loading={retrying}
            disabled={retrying}
            onClick={retry}
          >
            Retry failed
          </Button>
        ) : null}
      </p>
    </div>
  );
}
