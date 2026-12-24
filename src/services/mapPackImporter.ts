/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * mapPackImporter.ts — la puerta «Agregar mapa» (2026-12-21).
 *
 * Un gesto en la pantalla de mapas agrega un mapa desde un fichero
 * (por ejemplo, el .mbtiles descargado de la página de releases de
 * NIDO), como la puerta de packs de conocimiento agrega un .sqlite
 * (services/packImporter.ts). NADA se copia al sitio del mapa hasta
 * que todas las comprobaciones han pasado, en este orden, sobre la
 * copia que deja el selector:
 *
 *   1. el fichero es un .mbtiles y su tamaño está bajo el tope;
 *   2. su SHA-256 es el pin de una entrada del catálogo firmado
 *      (models/mapPackImport.ts): es, byte a byte, un mapa nuestro.
 *      Un fichero alterado en un byte ya no tiene esa huella y se
 *      rechaza aquí, sin instalar nada;
 *   3. su propia tabla de metadatos es la de un pack de mapa de
 *      NIDO (parseMapPackMeta, la misma vara que aplica el lector
 *      al abrirlo): la firma ata los bytes, y esta vara caza un
 *      pack bien firmado pero mal construido.
 *
 * Solo entonces la persona confirma (la pantalla enseña qué mapa
 * es y si entra nuevo o actualiza el que hay) y el fichero se
 * promueve a su sitio con promoteVerified: la misma disciplina
 * que una descarga del catálogo. Si el mapa ya estaba, la
 * promoción es la actualización atómica: el fichero anterior se
 * aparta, el nuevo entra, y el anterior solo se borra cuando el
 * nuevo está colocado; si la colocación falla, el anterior vuelve
 * a su sitio y la persona conserva su mapa. Tras promover, la
 * puerta deja el mismo asiento de diario que una descarga
 * (installState), para que la puerta de confianza lo tome por la
 * vía rápida y para que, si una versión futura de la app firma
 * una versión nueva de ese mapa, el instalado se reconozca como
 * el mismo mapa desactualizado y se ofrezca «Actualizar» en su
 * ficha, en vez de borrarse.
 *
 * Todo es local: sin red, sin cuenta, sin dependencias nuevas.
 */
import * as FileSystem from "expo-file-system/legacy";
import type * as SQLite from "expo-sqlite";
import { openSqliteReadOnly } from "../utils/openSqlite";
import { pickFiles } from "../utils/systemDialogs";
import { promoteVerified } from "../models/promoteVerified";
import { assetPath, ensureInstallReconciled, packFileState, sha256OfFile } from "../models/modelTrust";
import { recordInstall } from "../models/installState";
import { MAP_CATALOG, type CatalogModel } from "../models/manifest";
import {
  catalogMapForHash,
  classifyMapInstall,
  mapImportMaxBytes,
  type MapImportRejection,
  type MapInstallKind,
} from "../models/mapPackImport";
import { parseMapPackMeta } from "../maps/mapPackMeta";
import { discardPickedFiles } from "./pickedFileCleanup";

export type MapImportOutcome =
  | { status: "imported"; entry: CatalogModel }
  | { status: "updated"; entry: CatalogModel }
  | { status: "already-current"; entry: CatalogModel }
  | { status: "cancelled" }
  | { status: "rejected"; reason: MapImportRejection };

/** Lee la tabla `metadata` de un fichero de mapa, con el mismo manejo de rutas que packImporter. */
async function readMapMeta(uri: string): Promise<Record<string, string> | null> {
  const path = uri.replace(/^file:\/\//, "");
  if (!path.includes("/")) return null;
  let db: SQLite.SQLiteDatabase | null = null;
  try {
    // B-13: el fichero elegido solo se lee: ni se escribe ni se crea si falta.
    db = await openSqliteReadOnly(path);
    const rows = await db.getAllAsync<{ name: string; value: string }>("SELECT name, value FROM metadata");
    return Object.fromEntries(rows.map((r) => [String(r.name), String(r.value)]));
  } catch {
    return null;
  } finally {
    await db?.closeAsync().catch(() => {}); // silencio-justificado: cerrar la base del fichero elegido es limpieza; si falla, el sistema la cierra con el proceso
  }
}

/**
 * Ejecuta el gesto completo: elegir, comprobar, confirmar, promover.
 * `confirm` es el diálogo de la pantalla: recibe el mapa verificado
 * y si entra nuevo o actualiza, y resuelve true solo si la persona
 * acepta; nada se copia antes de que resuelva true, y un rechazo
 * nunca copia nada.
 *
 * El parámetro `catalog` es la costura de pruebas (como en
 * packImport.ts): las pruebas inyectan un catálogo con la huella
 * real de un fichero pequeño; la producción nunca lo pasa.
 */
export async function importMapFromFile(
  confirm: (entry: CatalogModel, kind: Exclude<MapInstallKind, "up-to-date">) => Promise<boolean>,
  catalog: readonly CatalogModel[] = MAP_CATALOG
): Promise<MapImportOutcome> {
  const pickedUris: string[] = [];
  try {
    return await importMapFromFileCore(confirm, catalog, pickedUris);
  } finally {
    await discardPickedFiles(pickedUris);
  }
}

async function importMapFromFileCore(
  confirm: (entry: CatalogModel, kind: Exclude<MapInstallKind, "up-to-date">) => Promise<boolean>,
  catalog: readonly CatalogModel[],
  pickedUris: string[]
): Promise<MapImportOutcome> {
  // La reconciliación del arranque va antes de mirar el disco: si
  // una promoción anterior murió a medias, el mapa anterior vuelve
  // a su sitio (promoteVerified) y esta puerta lo ve como lo que es.
  await ensureInstallReconciled();

  const picked = await pickFiles({
    // El selector de Android no puede prometer un MIME de MBTiles:
    // puede elegirse cualquier fichero y la extensión decide.
    type: "*/*",
    multiple: false,
    copyToCacheDirectory: true,
  });
  // M-05: si el selector FALLA (típico: no cabe la copia de 400 MB), el
  // error sale a la pantalla. Antes se leía como «canceló» y la persona
  // se quedaba mirando una pantalla que no decía nada.
  if (!picked || picked.canceled || picked.assets.length === 0) return { status: "cancelled" };
  const asset = picked.assets[0];
  pickedUris.push(asset.uri);

  // Paso 1 — es un .mbtiles y su tamaño está bajo el tope (antes de
  // hashear o copiar nada, como la puerta de packs).
  if (!asset.name.toLowerCase().endsWith(".mbtiles")) return { status: "rejected", reason: "not-a-map-pack" };
  const pickedInfo = await FileSystem.getInfoAsync(asset.uri).catch(() => null); // silencio-justificado: sin info del fichero elegido, el paso 1 lo rechaza como dañado
  const sizeBytes = asset.size ?? (pickedInfo?.exists ? pickedInfo.size ?? 0 : 0);
  if (sizeBytes > mapImportMaxBytes(catalog)) return { status: "rejected", reason: "too-large" };
  if (!pickedInfo?.exists || sizeBytes <= 0) return { status: "rejected", reason: "damaged" };

  // Paso 2 — la huella manda: solo el pin de un mapa del catálogo
  // firmado prueba que el fichero es nuestro, byte a byte.
  const fileSha256 = await sha256OfFile(asset.uri).catch(() => null); // silencio-justificado: sin huella no hay verificación posible y el paso 2 lo rechaza como dañado
  if (!fileSha256) return { status: "rejected", reason: "damaged" };
  const entry = catalogMapForHash(fileSha256, catalog);
  if (!entry) return { status: "rejected", reason: "not-signed-by-us" };

  // Paso 3 — la meta del propio fichero, con la vara del lector.
  const metaRows = await readMapMeta(asset.uri);
  if (!metaRows) return { status: "rejected", reason: "damaged" };
  const parsed = parseMapPackMeta(metaRows);
  if (!parsed.ok) return { status: "rejected", reason: "not-a-map-pack" };

  // ¿Qué hay hoy en el sitio de este mapa? La decisión sale de los
  // bytes: probados contra el pin (packFileState) cuando el diario
  // basta, y hasheando el fichero instalado cuando no.
  const destUri = assetPath(entry);
  const destInfo = await FileSystem.getInfoAsync(destUri).catch(() => null); // silencio-justificado: sin info del destino se trata como no instalado; la promoción posterior fallaría en voz alta si el sitio estuviera mal
  let kind: MapInstallKind;
  if (!destInfo?.exists || destInfo.isDirectory) {
    kind = classifyMapInstall(null, fileSha256);
  } else if ((await packFileState(entry)) === "current") {
    kind = classifyMapInstall(entry.sha256, fileSha256);
  } else {
    const oldSha = await sha256OfFile(destUri).catch(() => null); // silencio-justificado: un fichero instalado ilegible se sustituye como actualización; la promoción conserva el anterior hasta colocar el nuevo
    // Un fichero ilegible en el sitio del mapa se sustituye como
    // una actualización: el nuevo ya pasó todas las comprobaciones
    // y la promoción conserva el anterior hasta que el nuevo está
    // colocado, así que sustituirlo nunca deja sin mapa.
    kind = oldSha ? classifyMapInstall(oldSha, fileSha256) : "update";
  }
  if (kind === "up-to-date") return { status: "already-current", entry };

  if (!(await confirm(entry, kind))) return { status: "cancelled" };

  // Promoción al final, por renombrado con apartado: el mapa
  // anterior solo desaparece cuando el nuevo está en su sitio.
  await FileSystem.makeDirectoryAsync(`${FileSystem.documentDirectory}maps/`, { intermediates: true }).catch(() => {}); // silencio-justificado: la carpeta puede existir ya; si de verdad no se puede crear, la promoción falla en voz alta justo después
  await promoteVerified(asset.uri, destUri);

  // El asiento de diario de los bytes verificados, como el que deja
  // una descarga del catálogo: la primera apertura toma la vía
  // rápida de la puerta de confianza, y una versión futura de ese
  // mapa se reconocerá como actualización de este, no como un
  // fichero extraño que borrar.
  const placed = await FileSystem.getInfoAsync(destUri).catch(() => null); // silencio-justificado: la hora del fichero colocado solo alimenta la vía rápida del diario; sin ella, el asiento va sin mtime
  await recordInstall(entry.id, {
    status: "installed",
    sizeBytes: entry.sizeBytes,
    sha256: entry.sha256,
    ...(placed?.exists && typeof placed.modificationTime === "number"
      ? { mtimeMs: placed.modificationTime * 1000 }
      : {}),
  }).catch(() => {}); // silencio-justificado: el asiento de diario es una optimización de la puerta de confianza; sin él, la primera apertura verifica el fichero entero, como con los packs
  return { status: kind === "update" ? "updated" : "imported", entry };
}
