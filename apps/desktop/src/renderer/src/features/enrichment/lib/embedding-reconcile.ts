import type { Save } from "@/features/saves/types";

export interface EmbeddingFixes {
  /** Pool values that must be cleared because SQLite has no embedding. */
  clear: string[];
  /** SQLite values that must be restored into a stale pool. */
  restore: Array<{ id: string; model: string }>;
}

/** Keeps the pool's embedding marker in sync with SQLite in both directions. */
export function embeddingFixes(
  saves: Iterable<Pick<Save, "id" | "embeddingModel">>,
  persisted: ReadonlyMap<string, string>,
): EmbeddingFixes {
  const fixes: EmbeddingFixes = { clear: [], restore: [] };
  for (const save of saves) {
    const model = persisted.get(save.id);
    if (model) {
      if (save.embeddingModel !== model) {
        fixes.restore.push({ id: save.id, model });
      }
      continue;
    }
    if (save.embeddingModel) fixes.clear.push(save.id);
  }
  return fixes;
}
