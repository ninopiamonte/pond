import type {
  OnToolExecutionEndCallback,
  OnToolExecutionStartCallback,
} from "ai";
import { z } from "zod";
import type { AssistantToolStep } from "../../../shared/assistant";
import { sourceExcerpt } from "../../../shared/assistant-text";

const labels = new Map<string, string>(
  Object.entries({
    searchLibrary: "Search library",
    queryLibrary: "Query library",
    readSave: "Read Save",
    grepLibrary: "Search saved text",
    libraryOverview: "Library overview",
    listFolders: "Read folders",
    applyFilter: "Apply filter",
    setOverlay: "Set overlay",
    citeSaves: "Cite Saves",
    openSave: "Open Save",
    findDuplicates: "Find duplicates",
    describeSaves: "Describe images",
    proposeChanges: "Prepare changes for review",
    discoverPondOperations: "Find Pond capabilities",
    describePondOperation: "Read operation details",
    runPondOperation: "Use Pond",
    readPondOperationResult: "Read operation result",
    createRoutine: "Set up routine",
    updateRoutine: "Update routine",
    deleteRoutine: "Delete routine",
  }),
);

const SearchOutputSchema = z.object({
  saves: z.array(z.unknown()).optional(),
  total: z.number().optional(),
});
const ListOutputSchema = z.array(z.unknown());
const OverviewOutputSchema = z.object({ saves: z.number().optional() });

function resultSummary(toolName: string, output: unknown): string | undefined {
  if (toolName === "searchLibrary") {
    const parsed = SearchOutputSchema.safeParse(output);
    if (!parsed.success) return undefined;
    const matches = parsed.data.saves?.length ?? 0;
    return parsed.data.total === undefined
      ? `${matches} matches`
      : `${matches} matches of ${parsed.data.total.toLocaleString()} saves`;
  }
  if (toolName === "grepLibrary") {
    const parsed = ListOutputSchema.safeParse(output);
    return parsed.success ? `${parsed.data.length} matches` : undefined;
  }
  if (toolName === "libraryOverview") {
    const parsed = OverviewOutputSchema.safeParse(output);
    return parsed.success && parsed.data.saves !== undefined
      ? `${parsed.data.saves.toLocaleString()} saves`
      : undefined;
  }
  if (toolName === "listFolders") {
    const parsed = ListOutputSchema.safeParse(output);
    return parsed.success ? `${parsed.data.length} folders` : undefined;
  }
  return undefined;
}

interface ToolTrackerOptions {
  countSaves?: () => Promise<number>;
}

export function createToolTracker(
  signal: AbortSignal,
  onSteps?: (steps: AssistantToolStep[]) => void,
  options: ToolTrackerOptions = {},
) {
  let steps: AssistantToolStep[] = [];
  const update = (id: string, value: Partial<AssistantToolStep>) => {
    steps = steps.map((step) =>
      step.id === id ? { ...step, ...value } : step,
    );
    onSteps?.(steps);
  };
  const finishPending = () => {
    steps = steps.map((step) =>
      step.status === "running"
        ? { ...step, status: signal.aborted ? "stopped" : "error" }
        : step,
    );
    onSteps?.(steps);
  };
  const onToolExecutionStart: OnToolExecutionStartCallback = (event) => {
    signal.throwIfAborted();
    const toolName = event.toolCall.toolName;
    const label = labels.get(toolName);
    if (!label) return;
    const args = z
      .object({ query: z.string().catch("Recent Saves") })
      .catch({ query: "Recent Saves" })
      .parse(event.toolCall.input);
    const detail =
      toolName === "searchLibrary" ? sourceExcerpt(args.query, 150) : undefined;
    const id = event.toolCall.toolCallId;
    steps = [...steps, { id, label, detail, status: "running" }];
    onSteps?.(steps);
    if (toolName === "searchLibrary" && options.countSaves) {
      void options
        .countSaves()
        .then((total) => {
          const step = steps.find((entry) => entry.id === id);
          if (step?.status !== "running") return;
          update(id, {
            detail: `${detail ?? "Search"} · ${total.toLocaleString()} saves`,
          });
        })
        .catch(() => {});
    }
  };
  const onToolExecutionEnd: OnToolExecutionEndCallback = (event) => {
    const output =
      event.toolOutput.type === "tool-result"
        ? event.toolOutput.output
        : undefined;
    update(event.toolCall.toolCallId, {
      status: signal.aborted
        ? "stopped"
        : event.toolOutput.type === "tool-result"
          ? "complete"
          : "error",
      elapsedMs: event.toolExecutionMs,
      summary: output
        ? resultSummary(event.toolCall.toolName, output)
        : undefined,
    });
  };
  return {
    steps: () => steps,
    onToolExecutionStart,
    onToolExecutionEnd,
    finishPending,
  };
}
