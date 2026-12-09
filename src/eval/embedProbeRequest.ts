/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lado de la app de scripts/embed-probes-device.mjs (solo builds de
 * desarrollo, ver ChatScreen.tsx): toma la petición que el CLI dejó por
 * adb, incrusta el conjunto sonda fijo (src/rag/embeddingProbes.json) con
 * el motor de embeddings del teléfono (llama.rn, el modelo activo) y deja
 * el resultado en files/eval/ para que el CLI lo lea. Ver
 * embedProbeRequest.pure.ts para el porqué (auditoría de la 0.1.143).
 */
import * as FileSystem from "expo-file-system/legacy";
import { embeddingEngine } from "../rag/embed";
import PROBES from "../rag/embeddingProbes.json";
import { EVAL_RESULTS_DIR } from "./evalHarness";
import { EVAL_REQUESTS_DIR } from "./deviceEvalRequest";
import {
  EMBED_PROBE_PENDING_FILE,
  EmbedProbeRequest,
  EmbedProbeStatus,
  embedProbeOutput,
  embedProbeResultName,
  parseEmbedProbeRequest,
  validProbes,
} from "./embedProbeRequest.pure";

const PENDING_PATH = `${EVAL_REQUESTS_DIR}${EMBED_PROBE_PENDING_FILE}`;

async function writeStatus(status: Omit<EmbedProbeStatus, "updatedAt">): Promise<void> {
  await FileSystem.makeDirectoryAsync(EVAL_REQUESTS_DIR, { intermediates: true }).catch(() => {});
  await FileSystem.writeAsStringAsync(
    `${EVAL_REQUESTS_DIR}${status.requestId}.status.json`,
    JSON.stringify({ ...status, updatedAt: Date.now() })
  );
}

function toRunAsPath(uri: string): string {
  const docs = FileSystem.documentDirectory ?? "";
  return uri.startsWith(docs) ? `files/${uri.slice(docs.length)}` : uri;
}

/** Reclama la petición pendiente, si hay: borra el fichero para que corra una sola vez. */
export async function takePendingEmbedProbeRequest(): Promise<EmbedProbeRequest | null> {
  const info = await FileSystem.getInfoAsync(PENDING_PATH);
  if (!info.exists) return null;
  const text = await FileSystem.readAsStringAsync(PENDING_PATH);
  await FileSystem.deleteAsync(PENDING_PATH, { idempotent: true });
  try {
    return parseEmbedProbeRequest(text);
  } catch (e: any) {
    const id = /"requestId"\s*:\s*"([a-z0-9-]{1,64})"/.exec(text)?.[1] ?? "invalid";
    await writeStatus({ requestId: id, state: "failed", error: `invalid request: ${e?.message ?? e}` });
    return null;
  }
}

/** Incrusta las sondas con el motor del teléfono y escribe el resultado. Nunca lanza. */
export async function runEmbedProbeRequest(request: EmbedProbeRequest): Promise<void> {
  const { requestId, prefix } = request;
  try {
    if (!validProbes(PROBES)) throw new Error("src/rag/embeddingProbes.json is not a valid probe list");
    const total = PROBES.length;
    await writeStatus({ requestId, state: "running", completed: 0, total });
    if (!(await embeddingEngine.ensureLoaded())) throw new Error("the embedding model could not be loaded");
    const vectors: Float32Array[] = [];
    for (const probe of PROBES) {
      vectors.push(await embeddingEngine.embed(prefix + probe));
    }
    const output = embedProbeOutput(embeddingEngine.loadedModelSha256, prefix, vectors);
    await FileSystem.makeDirectoryAsync(EVAL_RESULTS_DIR, { intermediates: true }).catch(() => {});
    const uri = `${EVAL_RESULTS_DIR}${embedProbeResultName(requestId)}`;
    await FileSystem.writeAsStringAsync(uri, JSON.stringify(output));
    await writeStatus({ requestId, state: "done", completed: total, total, resultPath: toRunAsPath(uri) });
    console.log(`[EMBED-PROBES] ${requestId}: ${total} probes x ${vectors[0]?.length ?? 0} dims -> ${uri}`);
  } catch (e: any) {
    await writeStatus({ requestId, state: "failed", error: String(e?.message ?? e) }).catch(() => {});
    console.warn("[EMBED-PROBES] failed:", e?.message ?? e);
  }
}
