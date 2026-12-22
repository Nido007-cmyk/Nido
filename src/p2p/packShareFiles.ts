/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * packShareFiles.ts: mapas y paquetes grandes, del disco al disco.
 *
 * Reglas (2026-12-21):
 * - Solo viaja lo que está en el catálogo firmado con su SHA-256: los mapas y
 *   los paquetes que pasan del tope en memoria. Los `local-…`, nunca.
 * - El emisor prueba su fichero contra el catálogo antes de ofrecerlo.
 * - El receptor lo escribe aparte y en orden; si se corta, sigue desde el
 *   último trozo entero, incluso tras cerrar la app.
 * - Al final manda el SHA-256 del catálogo que lleva el RECEPTOR. Si no
 *   coincide, se borra todo y el mapa anterior sigue donde estaba.
 */
import type { CatalogModel } from "../models/manifest";
import { FILE_CHUNK_BYTES, MAX_PACK_SIZE_BYTES, isFileOffer, type PackAdvertisement } from "./packSharing";
import type { PackFileStore } from "./packShareService";

export interface PackFileDeps {
  /** Mapas y paquetes del catálogo que lleva esta app. */
  listEntries(): Promise<CatalogModel[]>;
  /** Carpeta de lo recibido a medias (con / al final). */
  partsDir: string;
  /** Ruta final de un fichero del catálogo. */
  pathOf(entry: CatalogModel): string;
  /** ¿El fichero instalado es, byte a byte, el del catálogo? */
  isCurrent(entry: CatalogModel): Promise<boolean>;
  /** Tamaño en bytes, o null si no existe. */
  sizeOf(path: string): Promise<number | null>;
  modifiedAt(path: string): Promise<number | null>;
  readAt(path: string, offset: number, length: number): Promise<string>;
  writeAt(path: string, offset: number, base64: string): Promise<void>;
  ensureDir(path: string): Promise<void>;
  listDir(path: string): Promise<string[]>;
  remove(path: string): Promise<void>;
  /** Bytes libres, o null si no se pueden leer. */
  freeBytes(): Promise<number | null>;
  sha256(path: string): Promise<string>;
  /** Coloca el fichero verificado en su sitio, con vuelta atrás. */
  install(entry: CatalogModel, verifiedPath: string): Promise<void>;
}

/** Aire que se deja libre además de lo que falta por recibir. */
export const FREE_SPACE_MARGIN_BYTES = 200 * 1024 * 1024;
/** Lo recibido a medias se guarda una semana. */
export const PART_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const SHA_RE = /^[0-9a-f]{64}$/;

/** La entrada del catálogo si este id viaja como fichero; null si no. */
export function fileShareable(entries: readonly CatalogModel[], id: string): CatalogModel | null {
  const e = entries.find((m) => m.id === id);
  if (!e || e.id.startsWith("local-") || !SHA_RE.test((e.sha256 ?? "").toLowerCase()) || !(e.sizeBytes > 0)) return null;
  if (e.format === "mbtiles-raster") return e;
  return e.format === "sqlite-pack" && e.sizeBytes > MAX_PACK_SIZE_BYTES ? e : null;
}

/** Una oferta de fichero solo se enseña si es la del catálogo, bit a bit. */
export function matchFileOffer(entries: readonly CatalogModel[], adv: PackAdvertisement): CatalogModel | null {
  if (!isFileOffer(adv)) return null;
  const e = fileShareable(entries, adv.id);
  return e && e.sizeBytes === adv.sizeBytes && e.sha256.toLowerCase() === adv.hash.toLowerCase() ? e : null;
}

export function partPath(partsDir: string, entry: CatalogModel): string {
  return `${partsDir}${entry.sha256.toLowerCase()}.part`;
}

export function makePackFileStore(deps: PackFileDeps): PackFileStore {
  const find = async (adv: PackAdvertisement) => {
    const e = matchFileOffer(await deps.listEntries(), adv);
    if (!e) throw new Error("la oferta no es del catálogo");
    return { entry: e, part: partPath(deps.partsDir, e) };
  };
  return {
    async describe(packId) {
      const e = fileShareable(await deps.listEntries(), packId);
      if (!e || !(await deps.isCurrent(e))) return null;
      return { id: e.id, name: e.label, description: e.description, sizeBytes: e.sizeBytes, sha256: e.sha256 };
    },
    async readChunk(packId, index) {
      const e = fileShareable(await deps.listEntries(), packId);
      if (!e) throw new Error("no viaja como fichero");
      return deps.readAt(deps.pathOf(e), index * FILE_CHUNK_BYTES, FILE_CHUNK_BYTES);
    },
    async prepare(adv) {
      const { entry, part } = await find(adv);
      if (await deps.isCurrent(entry)) return { ok: false, code: "already" };
      await deps.ensureDir(deps.partsDir);
      let have = (await deps.sizeOf(part)) ?? 0;
      if (have > entry.sizeBytes) {
        await deps.remove(part);
        have = 0;
      }
      const free = await deps.freeBytes();
      if (free !== null && free < entry.sizeBytes - have + FREE_SPACE_MARGIN_BYTES) return { ok: false, code: "no-space" };
      // Un trozo a medias (la app murió escribiendo) se vuelve a pedir entero.
      return { ok: true, next: have === entry.sizeBytes ? adv.chunkCount : Math.floor(have / FILE_CHUNK_BYTES) };
    },
    async writeChunk(adv, index, base64) {
      const { part } = await find(adv);
      await deps.writeAt(part, index * FILE_CHUNK_BYTES, base64);
    },
    async finish(adv) {
      const { entry, part } = await find(adv);
      if ((await deps.sizeOf(part)) !== entry.sizeBytes || (await deps.sha256(part)).toLowerCase() !== entry.sha256.toLowerCase()) {
        await deps.remove(part);
        return "integrity";
      }
      try {
        await deps.install(entry, part);
        return "ok";
      } catch {
        return "import"; // lo recibido sigue ahí: se puede volver a intentar
      }
    },
    async discard(adv) {
      await deps.remove((await find(adv)).part);
    },
  };
}

/** Arranque: fuera lo que ya no está en el catálogo y lo de hace más de una semana. */
export async function sweepStaleParts(deps: PackFileDeps, now = Date.now()): Promise<number> {
  const keep = new Set((await deps.listEntries()).map((e) => `${(e.sha256 ?? "").toLowerCase()}.part`));
  let removed = 0;
  for (const name of await deps.listDir(deps.partsDir)) {
    const path = `${deps.partsDir}${name}`;
    const at = await deps.modifiedAt(path);
    if (keep.has(name) && at !== null && now - at < PART_MAX_AGE_MS) continue;
    await deps.remove(path);
    removed += 1;
  }
  return removed;
}
