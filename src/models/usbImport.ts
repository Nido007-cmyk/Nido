/**
 * MIT License
 * Copyright (c) 2026 BOAR contributors (original idea and rules, UsbImport.kt)
 * Copyright (c) 2026 NIDO contributors (modifications)
 * See LICENSE file for details.
 */

/**
 * Instalar NIDO sin que el teléfono se conecte nunca: una computadora baja los
 * modelos y los paquetes, los comprueba y los manda por el cable
 * (scripts/usb-setup.mjs, docs/USB_SETUP.md). Aquí está la mitad del teléfono:
 * qué se acepta y en qué orden.
 *
 * Adaptado de BOAR (MIT). La diferencia: en NIDO solo entra lo que está en el
 * catálogo firmado. Allí la computadora puede mandar cualquier modelo.
 *
 * La computadora deja los ficheros en usb-import/ y, al final, el recado
 * `import.json`. Sin recado no hay nada que hacer: puede que todavía esté
 * mandando. El recado se borra cuando todo quedó en su sitio, así que un
 * teléfono que se apaga a mitad sigue donde iba al abrir NIDO.
 */
import type { CatalogModel } from "./manifest";

export const USB_NOTE = "import.json";
export const USB_STATUS = "status.json";
/** Lo que queda libre después del fichero más grande: chats, índices y el propio Android. */
export const USB_SPACE_MARGIN = 500 * 1024 * 1024;

export interface UsbNote {
  /** Distingue este envío de otro anterior: vuelve en cada estado. */
  transfer: string;
  language: "es" | "en" | "pt" | null;
  /** El modelo con el que contestar, si venía elegido. */
  model: string | null;
  files: string[];
  /** Quién lo mandó: solo cambia lo que se dice en la pantalla. */
  from: "computer" | "phone";
}

export function parseUsbNote(text: string | null): UsbNote | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text ?? "");
  } catch {
    return null;
  }
  const o = raw as Partial<Record<keyof UsbNote, unknown>> | null;
  if (!o || typeof o !== "object" || typeof o.transfer !== "string" || !o.transfer || !Array.isArray(o.files)) return null;
  return {
    transfer: o.transfer.slice(0, 64),
    language: o.language === "es" || o.language === "en" || o.language === "pt" ? o.language : null,
    model: typeof o.model === "string" ? o.model : null,
    files: o.files.filter((f): f is string => typeof f === "string"),
    from: o.from === "phone" ? "phone" : "computer",
  };
}

export type LeftOut = "missing" | "unknown" | "size" | "damaged" | "failed";

export interface UsbPlan {
  items: Array<{ asset: CatalogModel; name: string }>;
  /** Lo que no entra, y por qué. */
  leftOut: Record<string, LeftOut>;
}

export const fileName = (a: Pick<CatalogModel, "filename">): string => a.filename.split("/").pop()!;

/** Primero lo que hace útil a NIDO cuanto antes: el buscador y los paquetes; los modelos grandes, al final. */
const ORDER: Partial<Record<CatalogModel["kind"], number>> = { embedding: 0, corpus: 1, map: 2, speech: 3, llm: 5 };

/**
 * Qué se instala de lo que hay en la carpeta. Un fichero vale por su nombre y su
 * tamaño en el catálogo; la huella se comprueba al copiarlo. `have`: los que ya
 * están puestos (de un intento anterior).
 */
export function planUsb(folder: ReadonlyMap<string, number>, note: UsbNote, catalog: readonly CatalogModel[], have: ReadonlySet<string>): UsbPlan {
  const byName = new Map(catalog.map((a) => [fileName(a), a]));
  const items: UsbPlan["items"] = [];
  const leftOut: UsbPlan["leftOut"] = {};
  for (const name of new Set(note.files)) {
    const asset = byName.get(name);
    if (!asset) leftOut[name] = "unknown";
    else if (have.has(asset.id)) continue;
    else if (!folder.has(name)) leftOut[name] = "missing";
    else if (folder.get(name) !== asset.sizeBytes) leftOut[name] = "size";
    else items.push({ asset, name });
  }
  items.sort((a, b) => (ORDER[a.asset.kind] ?? 4) - (ORDER[b.asset.kind] ?? 4) || a.asset.sizeBytes - b.asset.sizeBytes);
  return { items, leftOut };
}

export interface UsbProgress {
  state: "copying" | "indexing" | "done";
  /** El que se está guardando. */
  asset: CatalogModel | null;
  done: number;
  total: number;
}

export interface UsbResult {
  installed: CatalogModel[];
  leftOut: Record<string, LeftOut>;
}

/** Falta sitio: se dice cuánto, y lo mandado se queda para otro intento. */
export class UsbNoSpace extends Error {
  constructor(readonly needed: number) {
    super(`USB import needs ${needed} bytes free`);
  }
}

export interface UsbDeps {
  folder: {
    list(): Promise<Array<{ name: string; size: number }>>;
    read(name: string): Promise<string | null>;
    write(name: string, text: string): Promise<unknown>;
    remove(name: string): Promise<unknown>;
  };
  catalog: readonly CatalogModel[];
  isInstalled(asset: CatalogModel): Promise<boolean>;
  /** Copia comprobando la huella y lo apunta como instalado; lanza si no es el que dice el catálogo. */
  install(asset: CatalogModel, name: string, onBytes: (bytes: number) => void): Promise<void>;
  freeBytes(): Promise<number>;
  /** El idioma y los modelos elegidos en la computadora. */
  choose(note: UsbNote, installed: readonly CatalogModel[]): Promise<void>;
  /** Pone la biblioteca que trae la app, como hace el asistente de inicio. */
  index(): Promise<void>;
}

/** El recado de la computadora, si hay uno por atender. `putOff`: el envío que la persona dejó para luego. */
export async function pendingUsb(folder: UsbDeps["folder"], putOff: string | null): Promise<UsbNote | null> {
  const note = parseUsbNote(await folder.read(USB_NOTE));
  return note && note.transfer !== putOff ? note : null;
}

export async function runUsb(note: UsbNote, deps: UsbDeps, onProgress: (p: UsbProgress) => void): Promise<UsbResult> {
  // Lo que pasa se escribe para la computadora; que no se pueda escribir no detiene nada.
  const tell = (state: string, extra: object = {}) =>
    deps.folder.write(USB_STATUS, JSON.stringify({ transfer: note.transfer, state, ...extra })).catch(() => undefined); // silencio-justificado: solo informa a la computadora; el resultado también se ve en el teléfono
  try {
    const folder = new Map((await deps.folder.list()).map((f) => [f.name, f.size]));
    const have = new Set<string>();
    for (const a of deps.catalog) if (note.files.includes(fileName(a)) && (await deps.isInstalled(a))) have.add(a.id);
    const { items, leftOut } = planUsb(folder, note, deps.catalog, have);
    const total = items.reduce((sum, i) => sum + i.asset.sizeBytes, 0);
    const needed = Math.max(0, ...items.map((i) => i.asset.sizeBytes)) + USB_SPACE_MARGIN;
    if (items.length > 0 && (await deps.freeBytes()) < needed) throw new UsbNoSpace(needed);

    const installed = deps.catalog.filter((a) => have.has(a.id));
    let before = 0;
    for (const { asset, name } of items) {
      const show = (bytes: number) => {
        onProgress({ state: "copying", asset, done: before + bytes, total });
        void tell("copying", { file: name, done: before + bytes, total });
      };
      show(0);
      try {
        await deps.install(asset, name, show);
        installed.push(asset);
      } catch (e) {
        console.warn(`[usb] ${name}:`, e instanceof Error ? e.message : String(e));
        leftOut[name] = /SHA-256/i.test(String(e)) ? "damaged" : "failed";
      }
      // Guardado o dañado, la copia que llegó ya no sirve; si falló por otra cosa se queda para reintentar.
      if (leftOut[name] !== "failed") await deps.folder.remove(name).catch(() => undefined); // silencio-justificado: sobra un fichero; la computadora vacía la carpeta al terminar
      before += asset.sizeBytes;
    }
    // Lo que ya estaba puesto de un intento anterior también sobra en la carpeta.
    for (const a of deps.catalog) if (have.has(a.id) && folder.has(fileName(a))) await deps.folder.remove(fileName(a)).catch(() => undefined); // silencio-justificado: igual que arriba

    onProgress({ state: "indexing", asset: null, done: total, total });
    await tell("indexing");
    await deps.choose(note, installed);
    await deps.index();
    await deps.folder.remove(USB_NOTE);
    onProgress({ state: "done", asset: null, done: total, total });
    await tell("done", { installed: installed.map((a) => a.id), leftOut });
    return { installed, leftOut };
  } catch (e) {
    await tell("failed", e instanceof UsbNoSpace ? { reason: "space", needed: e.needed } : { reason: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}
