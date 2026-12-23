/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Phase 7 (docs/ADAPTIVE_ROUTING.md) — persistent, model-tagged execution
 * telemetry. Local/offline only (SQLite, same file as everything else in
 * rag/db.ts — never transmitted). This is the persistent source of truth;
 * src/services/telemetry.ts's in-memory QueryStats stays as a separate,
 * unmodified compatibility layer for the existing live Usage Stats display
 * — this module doesn't replace it, it's the new thing that survives a
 * reload/restart.
 *
 * Deliberately never stores the user's prompt or the generated response
 * text — this is engineering/debugging data (timing, model, task
 * classification), not a copy of conversation history.
 *
 * Row (de)serialization and export formatting live in executionTelemetry.
 * pure.ts (native-module-free, unit-tested); this file is just the
 * SQLite/file-system/sharing glue around it.
 */
import * as FileSystem from "expo-file-system/legacy";
import { canShareFiles, shareFile } from "../utils/systemDialogs";
import { getDb, writeTransaction } from "../rag/db";
import {
  ExecutionTelemetryRecord,
  ExecutionRow,
  newExecutionId,
  toExecutionRow,
  fromExecutionRow,
  executionRecordsToJson,
  executionRecordsToCsv,
  telemetryExportToJson,
  telemetryExportToCsv,
  type RamRejectionExportRow,
} from "./executionTelemetry.pure";
import { listStoredRamRejections } from "../inference/telemetry";

export type { ModelResidency, ExecutionOutcome, ExecutionTelemetryRecord } from "./executionTelemetry.pure";
export { executionRecordsToJson, executionRecordsToCsv } from "./executionTelemetry.pure";

/** Fire-and-forget from the caller's point of view is NOT this function's job — it awaits the insert, but never throws in a way that should block a chat response; callers should call this after the user already has their answer, not in the critical path. */
/**
 * Tope de filas de execution_telemetry (P-06, auditoría de
 * rendimiento 2026-11-01): la ventana mayor que la casa lee es la
 * exportación (1.000; la lista por defecto lee 200), así que guardar
 * más que eso compra cero y la tabla solo crece — del orden de
 * 0,5 MB por cada 1.000 ejecuciones, sin límite, en un aparato que
 * vive sin conexión y sin nadie que la pode. Sin agregado guardado,
 * a propósito: nada lee agregados históricos de esta tabla; lo que
 * se pierde son filas que nadie abría.
 */
const EXECUTION_TELEMETRY_MAX_ROWS = 1000;

export async function recordExecution(record: Omit<ExecutionTelemetryRecord, "id" | "createdAt">): Promise<void> {
  // R2: por el ciclo de vida guardado: telemetría obsoleta no puede recrear
  // la base tras Clear All Data.
  const id = newExecutionId();
  const createdAt = Date.now();
  const row = toExecutionRow(record, id, createdAt);
  await writeTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT INTO execution_telemetry (
        id, created_at, model_id, task_type, adaptive_routing_used, reason_codes,
        retrieval_used, model_switches, cross_message_model_switch, model_residency,
        model_load_ms, ttft_ms, generation_latency_ms, total_latency_ms,
        tokens_generated, tok_per_sec, peak_rss_bytes, outcome, error_message
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row
    );
    // La poda viaja DENTRO de la misma transacción que la inserción:
    // una fila nueva nunca queda sin podar ni una poda sin su fila.
    // El desempate por id hace el corte determinista cuando dos
    // filas comparten milisegundo (la lectura ordena por created_at).
    await txn.runAsync(
      `DELETE FROM execution_telemetry WHERE id NOT IN (
         SELECT id FROM execution_telemetry
         ORDER BY created_at DESC, id DESC LIMIT ?
       )`,
      [EXECUTION_TELEMETRY_MAX_ROWS]
    );
  });
}

export async function listRecentExecutions(limit = 200): Promise<ExecutionTelemetryRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ExecutionRow>(
    `SELECT * FROM execution_telemetry ORDER BY created_at DESC LIMIT ?`,
    [limit]
  );
  return rows.map(fromExecutionRow);
}

export async function clearExecutionTelemetry(): Promise<void> {
  // R2: ver recordExecution.
  await writeTransaction(async (txn) => {
    await txn.runAsync(`DELETE FROM execution_telemetry`);
  });
}

/**
 * Writes the export to a temp file and hands off to the OS share sheet —
 * same pattern as documentImporter.ts's exportCollection(), the existing
 * precedent for getting app data off the device. The user picks the
 * transport (a file manager, email, Bluetooth, etc.) themselves; this
 * doesn't transmit anything on its own.
 */
export async function exportExecutionTelemetry(format: "json" | "csv"): Promise<void> {
  const records = await listRecentExecutions(1000);
  // 0.1.84: los rechazos del pre-flight viajan en la misma
  // exportación (antes no los leía nadie). Sin rechazos guardados, el
  // contenido es el histórico, byte a byte.
  const rejections: RamRejectionExportRow[] = await listStoredRamRejections(200).catch(() => []);
  const content =
    format === "json"
      ? rejections.length > 0
        ? telemetryExportToJson(records, rejections)
        : executionRecordsToJson(records)
      : telemetryExportToCsv(records, rejections);
  const path = `${FileSystem.cacheDirectory}execution_telemetry.${format}`;
  await FileSystem.writeAsStringAsync(path, content);

  if (await canShareFiles()) {
    await shareFile(path, {
      mimeType: format === "json" ? "application/json" : "text/csv",
      dialogTitle: "Export execution telemetry",
    });
  } else {
    throw new Error("Sharing isn't available on this device");
  }
}
