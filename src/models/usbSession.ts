/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La instalación por USB en el teléfono de verdad: usbImport.ts con la carpeta,
 * los ficheros y los ajustes de NIDO. Una sola a la vez, aunque la pantalla se
 * desmonte (un bloqueo, un giro): al volver enseña por dónde va.
 */
import * as FileSystem from "expo-file-system/legacy";
import { usbFolder } from "../../modules/bundled-assets/usbImport";
import { searchModelFrom } from "./handoff";
import { forgetOldHandoff } from "./handoffSession";
import { ModelManager } from "./ModelManager";
import { MODEL_CATALOG } from "./manifest";
import { pendingUsb, runUsb, type UsbNote, type UsbProgress, type UsbResult } from "./usbImport";

/** El envío que la persona dejó para luego. Es un número de envío, nada suyo. */
const PUT_OFF = `${FileSystem.documentDirectory}usb-import-put-off`;

export async function usbWaiting(): Promise<UsbNote | null> {
  if (!usbFolder) return null;
  void forgetOldHandoff();
  try {
    const putOff = await FileSystem.readAsStringAsync(PUT_OFF).catch(() => null); // silencio-justificado: sin esa marca no se dejó ninguno para luego
    // Esto va entre el desbloqueo y la app: si la carpeta no contesta, NIDO abre igual.
    return await Promise.race([pendingUsb(usbFolder, putOff), new Promise<null>((done) => setTimeout(() => done(null), 3000))]);
  } catch (e) {
    console.warn("[usb]", e instanceof Error ? e.message : String(e));
    return null;
  }
}

/** «Ahora no»: NIDO abre sin esto hasta que la computadora mande otro. */
export async function putOffUsb(note: UsbNote): Promise<void> {
  await FileSystem.writeAsStringAsync(PUT_OFF, note.transfer);
}

async function choose(note: UsbNote): Promise<void> {
  const [{ setActiveModelId, setLanguageId, getActiveModelId }, { default: i18n }, V] = await Promise.all([
    import("./settings"),
    import("../i18n"),
    import("../rag/packVariants"),
  ]);
  const models = new ModelManager();
  const have = async (id: string | null | undefined) => {
    const asset = MODEL_CATALOG.find((m) => m.id === id);
    return !!asset && (await models.statusOf(asset)).present;
  };
  if (note.language) {
    await setLanguageId(note.language);
    await i18n.changeLanguage(note.language);
  }
  if (await have(note.model)) await setActiveModelId("llm", note.model!);
  // El buscador, como en el asistente de inicio: solo si todavía no hay ninguno en uso.
  if (!(await getActiveModelId("embedding").catch(() => null))) { // silencio-justificado: sin poder leerlo se trata como el asistente, sin buscador en uso
    const { countChunkVectors, resetEmbeddingsForModel } = await import("../rag/db");
    const installed: string[] = [];
    for (const m of MODEL_CATALOG) if (m.kind === "embedding" && (await have(m.id))) installed.push(m.id);
    const search = V.embeddingModelById(searchModelFrom(installed, V.defaultEmbeddingIdForLanguage(i18n.language)));
    if (search && installed.includes(search.id) && (await countChunkVectors()).withVector === 0) {
      await resetEmbeddingsForModel(search.sha256);
      await setActiveModelId("embedding", search.id);
    }
  }
}

interface Running {
  promise: Promise<UsbResult>;
  last: UsbProgress | null;
}
let running: Running | null = null;
const watchers = new Set<(p: UsbProgress) => void>();

/** Lo empieza, o se une al que ya va. */
export function startUsb(note: UsbNote, watch: (p: UsbProgress) => void): { result: Promise<UsbResult>; unwatch: () => void } {
  watchers.add(watch);
  if (running?.last) watch(running.last);
  if (!running) {
    const folder = usbFolder!;
    const manager = new ModelManager();
    const mine: Running = {
      last: null,
      promise: runUsb(
        note,
        {
          folder,
          catalog: MODEL_CATALOG,
          isInstalled: async (a) => (await manager.statusOf(a)).present,
          install: async (asset, name, onBytes) => {
            const sub = folder.addListener("onBytes", (e) => e.name === name && onBytes(e.bytes));
            try {
              await manager.installFromUsb(asset, (dest, sha256) => folder.take(name, dest, sha256));
            } finally {
              sub.remove();
            }
          },
          freeBytes: () => FileSystem.getFreeDiskStorageAsync(),
          choose,
          index: async () => (await import("../rag/seedCorpus")).seedKnowledgeBaseIfEmpty(),
        },
        (p) => {
          mine.last = p;
          watchers.forEach((w) => w(p));
        },
      ).finally(() => {
        running = null;
      }),
    };
    running = mine;
  }
  return { result: running.promise, unwatch: () => watchers.delete(watch) };
}
