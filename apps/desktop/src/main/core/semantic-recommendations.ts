import { type SaveStatus, saveFolders, saves } from "@pond/schema/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  mediaEmbeddingVersion,
  normalizedEmbeddingVector,
  textEmbeddingVersion,
} from "../../shared/embeddings";
import type { Db } from "../db";
import { knnVec, parseJsonVector } from "./vec-index";

export type RecommendationReason = "semantically-related" | "already-organized";

export interface SemanticRecommendationCandidate {
  id: string;
  distance: number;
  deleted?: boolean;
  admissible?: boolean;
}

export interface RankedRecommendation {
  id: string;
  score: number;
  reason: RecommendationReason;
}

export function rankRecommendations(input: {
  sourceId: string;
  semantic: SemanticRecommendationCandidate[];
  alreadyOrganizedIds: ReadonlySet<string>;
  limit: number;
}): RankedRecommendation[] {
  const limit = Math.max(0, Math.floor(input.limit));
  return input.semantic
    .filter(
      (candidate) =>
        candidate.id !== input.sourceId &&
        candidate.deleted !== true &&
        candidate.admissible !== false &&
        Number.isFinite(candidate.distance),
    )
    .map<RankedRecommendation>((candidate) => ({
      id: candidate.id,
      score: 1 - candidate.distance,
      reason: input.alreadyOrganizedIds.has(candidate.id)
        ? "already-organized"
        : "semantically-related",
    }))
    .sort(
      (left, right) =>
        right.score - left.score ||
        (left.id < right.id ? -1 : left.id > right.id ? 1 : 0),
    )
    .slice(0, limit);
}

const MAX_RELATED_SAVES = 100;

interface RecommendationSource {
  vector?: number[];
  model?: string;
  textVector?: number[];
  textModel?: string;
  status: SaveStatus;
  deleted: boolean;
}

export interface RelatedSavesStore {
  source(id: string): Promise<RecommendationSource | null>;
  neighbors(
    vector: number[],
    limit: number,
  ): Array<{ id: string; distance: number }>;
  textNeighbors?(
    vector: number[],
    limit: number,
  ): Array<{ id: string; distance: number }>;
  admissibleIds(ids: string[], model: string): Promise<ReadonlySet<string>>;
  textAdmissibleIds?(
    ids: string[],
    model: string,
  ): Promise<ReadonlySet<string>>;
  alreadyOrganizedIds(
    sourceId: string,
    candidateIds: string[],
  ): Promise<ReadonlySet<string>>;
}

const VISUAL_WEIGHT = 0.6;
const TEXT_WEIGHT = 0.4;

function isAdmissibleSourceVector(vector: number[]): boolean {
  try {
    normalizedEmbeddingVector(vector);
    return true;
  } catch {
    return false;
  }
}

interface SourceEmbedding {
  kind: "clip" | "text";
  vector: number[];
  model: string;
}

export async function relatedSavesWithStore(
  store: RelatedSavesStore,
  input: { id: string; limit?: number },
  currentModel = mediaEmbeddingVersion(),
  currentTextModel = textEmbeddingVersion(),
): Promise<{ items: RankedRecommendation[] }> {
  const limit = Math.min(
    Math.max(1, Math.floor(input.limit ?? 12)),
    MAX_RELATED_SAVES,
  );
  const source = await store.source(input.id);
  if (!source || source.deleted || source.status !== "complete") {
    return { items: [] };
  }

  const embeddings: SourceEmbedding[] = [];
  if (
    source.vector &&
    source.model === currentModel &&
    isAdmissibleSourceVector(source.vector)
  ) {
    embeddings.push({
      kind: "clip",
      vector: source.vector,
      model: source.model,
    });
  }
  if (
    source.textVector &&
    source.textModel === currentTextModel &&
    isAdmissibleSourceVector(source.textVector)
  ) {
    embeddings.push({
      kind: "text",
      vector: source.textVector,
      model: source.textModel,
    });
  }
  if (embeddings.length === 0) return { items: [] };
  const hybrid = embeddings.length === 2;

  const candidates = new Map<string, number>();
  const candidateIds = new Set<string>();
  for (const embedding of embeddings) {
    const neighbors =
      embedding.kind === "clip"
        ? store.neighbors(embedding.vector, Math.max(limit * 8, 200))
        : (store.textNeighbors?.(embedding.vector, Math.max(limit * 8, 200)) ??
          []);
    const ids = neighbors
      .map((candidate) => candidate.id)
      .filter((id) => id !== input.id);
    if (ids.length === 0) continue;
    const admissible =
      embedding.kind === "clip"
        ? await store.admissibleIds(ids, embedding.model)
        : ((await store.textAdmissibleIds?.(ids, embedding.model)) ??
          new Set<string>());
    for (const candidate of neighbors) {
      if (candidate.id === input.id || !admissible.has(candidate.id)) continue;
      candidateIds.add(candidate.id);
      const weight = hybrid
        ? embedding.kind === "clip"
          ? VISUAL_WEIGHT
          : TEXT_WEIGHT
        : 1;
      candidates.set(
        candidate.id,
        (candidates.get(candidate.id) ?? 0) + (1 - candidate.distance) * weight,
      );
    }
  }
  if (candidates.size === 0) return { items: [] };

  const alreadyOrganizedIds = await store.alreadyOrganizedIds(input.id, [
    ...candidateIds,
  ]);
  return {
    items: rankRecommendations({
      sourceId: input.id,
      semantic: [...candidates.entries()].map(([id, score]) => ({
        id,
        distance: 1 - score,
      })),
      alreadyOrganizedIds,
      limit,
    }),
  };
}

function relatedSavesStore(db: Db): RelatedSavesStore {
  return {
    async source(id) {
      const [source] = await db
        .select({
          clipEmbedding: saves.clipEmbedding,
          clipModel: saves.clipModel,
          embedding: saves.embedding,
          embeddingModel: saves.embeddingModel,
          deletedAt: saves.deletedAt,
          status: saves.status,
        })
        .from(saves)
        .where(eq(saves.id, id))
        .limit(1);
      if (!source) return null;
      const vector = parseJsonVector(source.clipEmbedding) ?? undefined;
      const textVector = parseJsonVector(source.embedding) ?? undefined;
      if (!vector && !textVector) return null;
      return {
        vector,
        model: source.clipModel ?? undefined,
        textVector,
        textModel: source.embeddingModel ?? undefined,
        status: source.status,
        deleted: source.deletedAt !== null,
      };
    },
    neighbors(vector, limit) {
      return knnVec(db.$raw, "clip", vector, limit);
    },
    textNeighbors(vector, limit) {
      return knnVec(db.$raw, "text", vector, limit);
    },
    async admissibleIds(ids, model) {
      if (!ids.length) return new Set();
      const rows = await db
        .select({ id: saves.id })
        .from(saves)
        .where(
          and(
            inArray(saves.id, ids),
            isNull(saves.deletedAt),
            eq(saves.status, "complete"),
            eq(saves.clipModel, model),
          ),
        );
      return new Set(rows.map((row) => row.id));
    },
    async textAdmissibleIds(ids, model) {
      if (!ids.length) return new Set();
      const rows = await db
        .select({ id: saves.id })
        .from(saves)
        .where(
          and(
            inArray(saves.id, ids),
            isNull(saves.deletedAt),
            eq(saves.status, "complete"),
            eq(saves.embeddingModel, model),
          ),
        );
      return new Set(rows.map((row) => row.id));
    },
    async alreadyOrganizedIds(sourceId, candidateIds) {
      if (!candidateIds.length) return new Set();
      const sourceFolders = await db
        .select({ folderId: saveFolders.folderId })
        .from(saveFolders)
        .where(eq(saveFolders.saveId, sourceId));
      if (!sourceFolders.length) return new Set();
      const rows = await db
        .selectDistinct({ id: saveFolders.saveId })
        .from(saveFolders)
        .where(
          and(
            inArray(
              saveFolders.folderId,
              sourceFolders.map((row) => row.folderId),
            ),
            inArray(saveFolders.saveId, candidateIds),
          ),
        );
      return new Set(rows.map((row) => row.id));
    },
  };
}

export async function relatedSaves(
  db: Db,
  input: { id: string; limit?: number },
): Promise<{ items: RankedRecommendation[] }> {
  return relatedSavesWithStore(relatedSavesStore(db), input);
}
