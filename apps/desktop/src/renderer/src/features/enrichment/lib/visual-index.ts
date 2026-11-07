import {
  mediaEmbeddingVersion,
  normalizedEmbeddingVector,
} from "@shared/embeddings";
import {
  POST_RENDER_DARK_KIND,
  POST_RENDER_LIGHT_KIND,
  POSTER_KIND,
} from "@shared/save-file-names";
import { buildPondUrl } from "@/features/saves/lib/media/url";
import { pool, upsertSave } from "@/features/saves/pool";
import type { Save } from "@/features/saves/types";
import { getPrefsSnapshot } from "@/shared/state/prefs";
import { setMediaEmbedding } from "../state/media-embedding-store";
import { mediaImageEmbedding } from "./clip";
import { loadImage } from "./image";
import { DISABLED_HINTS, TASK_ENABLED, type TaskResult } from "./tasks";

export interface VisualIndexTarget {
  kind: "poster" | "screenshot" | "image";
  label: string;
  description: string;
  url: string;
}

export function visualIndexTarget(save: Save): VisualIndexTarget | null {
  const poster = save.files.find((file) => file.kind === POSTER_KIND);
  if (poster) {
    return {
      kind: "poster",
      label: "Poster",
      description:
        "This save has a poster but no downloaded video, so Related will use the poster.",
      url: buildPondUrl(save.id, poster),
    };
  }
  const screenshot =
    save.files.find((file) => file.kind === POST_RENDER_LIGHT_KIND) ??
    save.files.find((file) => file.kind === POST_RENDER_DARK_KIND);
  if (screenshot) {
    return {
      kind: "screenshot",
      label: "Screenshot",
      description:
        "This save has a screenshot instead of a media file, so Related will use the screenshot.",
      url: buildPondUrl(save.id, screenshot),
    };
  }
  const image = save.files.find((file) => file.kind === "image");
  if (image) {
    return {
      kind: "image",
      label: "Image",
      description: "This image has not been indexed for Related yet.",
      url: buildPondUrl(save.id, image),
    };
  }
  return null;
}

export async function indexVisual(saveId: string): Promise<TaskResult> {
  if (!TASK_ENABLED.clip(getPrefsSnapshot())) {
    return { ok: false, message: DISABLED_HINTS.clip };
  }
  const save = pool.get(saveId);
  if (!save) return { ok: false, message: "Save not found." };
  const target = visualIndexTarget(save);
  if (!target) {
    return { ok: false, message: "This save has no image or video to index." };
  }
  try {
    const image = await loadImage(target.url);
    const vector = Float32Array.from(
      normalizedEmbeddingVector(await mediaImageEmbedding(image)),
    );
    const model = mediaEmbeddingVersion();
    await setMediaEmbedding(saveId, vector, model);
    const current = pool.get(saveId);
    if (current) upsertSave({ ...current, clipModel: model });
    return { ok: true, message: `Indexed ${target.label.toLowerCase()}.` };
  } catch {
    return { ok: false, message: "Couldn't index this save." };
  }
}
