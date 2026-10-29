import { compareVersions } from "@pond/schema/changelog";
import { z } from "zod";
import {
  isUnreachable,
  type NativeUnreachable,
  nativeCall,
} from "@/utils/native";
import { themeVarsSchema } from "@/utils/theme";

const libraryInfoSchema = z.object({
  name: z.string().min(1),
  counts: z.object({ active: z.number() }).optional().catch(undefined),
  theme: themeVarsSchema.nullish().catch(undefined),
});

type LibraryInfo = z.infer<typeof libraryInfoSchema>;

/** The app reports its version; a mismatch with this build is worth surfacing before a save fails. */
export interface AppConnection {
  app: string;
  extension: string;
  /** The app is newer than this extension, so features may be missing until it updates. */
  outdated: boolean;
  /** This extension is newer than the app. */
  appOutdated: boolean;
}

export type ProbeResult =
  | { state: "offline"; reason: NativeUnreachable }
  | { state: "connected"; library: LibraryInfo; connection: AppConnection };

export const OFFLINE: ProbeResult = { state: "offline", reason: "offline" };

async function readConnection(): Promise<AppConnection | null> {
  const hello = await nativeCall({ type: "hello" });
  if (!hello.ok) return null;
  const parses = z
    .object({ app: z.string().min(1), version: z.string().min(1) })
    .safeParse(hello.data);
  if (!parses.success) return null;
  return connectionFrom(parses.data.version);
}

/** Compares the app's version with this build's, so the popup can warn before a save fails. */
export function connectionFrom(
  app: string,
  extension = browser.runtime.getManifest().version,
): AppConnection {
  return {
    app,
    extension,
    outdated: compareVersions(app, extension) > 0,
    appOutdated: compareVersions(extension, app) > 0,
  };
}

export async function probe(): Promise<ProbeResult> {
  const [result, connection] = await Promise.all([
    nativeCall({ type: "library.info" }),
    readConnection(),
  ]);
  if (!result.ok) {
    if (isUnreachable(result.error))
      return { state: "offline", reason: result.error };
    /** Pond answered but rejected the request, so it's older than this extension. */
    if (result.error === "invalid")
      return { state: "offline", reason: "incompatible" };
    return OFFLINE;
  }
  const library = libraryInfoSchema.safeParse(result.data);
  if (!library.success) return { state: "offline", reason: "incompatible" };
  return {
    state: "connected",
    library: library.data,
    connection: connection ?? {
      app: "",
      extension: browser.runtime.getManifest().version,
      outdated: false,
      appOutdated: false,
    },
  };
}
