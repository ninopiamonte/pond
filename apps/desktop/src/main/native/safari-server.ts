import type { Server } from "node:net";
import log from "electron-log/main.js";

const RETRY_MS = 15_000;
const ATTEMPTS = 40;

interface SafariServerOptions {
  /** Binds the socket on the app group container path. */
  start: () => Promise<Server>;
  attempts?: number;
  retryMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * macOS creates the app group container only once the Safari extension runs, so
 * the first bind can fail with EPERM on a fresh install. Retry quietly instead of
 * reporting an error the user cannot act on, and stop once the socket is bound.
 */
export async function startSafariNativeServer({
  start,
  attempts = ATTEMPTS,
  retryMs = RETRY_MS,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms).unref()),
}: SafariServerOptions): Promise<Server | null> {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await start();
    } catch (error) {
      const detail = error instanceof Error ? error.message : "unknown error";
      if (attempt === attempts) {
        log.info(
          "[pond] Safari extension socket unavailable; the Safari extension will look for it on its next launch",
          detail,
        );
        return null;
      }
      if (attempt === 1)
        log.info(
          "[pond] Safari extension socket not ready yet; retrying in the background",
          detail,
        );
      await sleep(retryMs);
    }
  }
  return null;
}
