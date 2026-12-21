/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { MAP_CATALOG, type CatalogModel } from "./manifest";
import { mapPacks } from "../maps/mapPacks";

/**
 * mapPackImport.ts — el núcleo puro de la puerta «Agregar mapa».
 *
 * Hasta hoy un mapa solo podía llegar al teléfono bajándolo del
 * catálogo firmado que viaja dentro de la app: un mapa nuevo no
 * existía para la app hasta que salía una versión nueva de la app
 * (San Diego se firmó y se publicó, y la 0.1.154 no lo enseñaba).
 * El dueño pidió la otra vía (2026-12-21): «Deberíamos tener la
 * opción de agregar mapas firmados por nosotros, como los packs de
 * Salvora» — la persona descarga el fichero del pack y lo agrega
 * ella misma, y la app lo verifica contra nuestra firma antes de
 * instalarlo. Y su ampliación del mismo día: «si un mapa se
 * arregla debería poder actualizar el que ya tienen».
 *
 * La firma que manda es la de siempre: el catálogo dentro de la app
 * está firmado entero (manifestTrust.ts) y cada entrada de mapa
 * lleva el SHA-256 exacto del fichero publicado. La regla de la
 * casa para las releases lo dice sin rodeos: una app instalada solo
 * acepta los bytes exactos que nombra su propio catálogo. Por eso
 * esta puerta no necesita fichero acompañante: la identidad del
 * mapa ES su huella. Si la huella del fichero elegido es el pin de
 * una entrada del catálogo, el fichero es, byte a byte, el mapa que
 * firmamos; si no es ningún pin, no es un mapa nuestro y se
 * rechaza — incluido el fichero alterado en un solo byte, cuya
 * huella ya no es el pin. Es la misma vara que la puerta de packs
 * de conocimiento aplica a los .sqlite (models/packImport.ts), con
 * la vía que les toca a los mapas: los mapas son packs de NIDO y su
 * atestación es el pin del catálogo, no una firma por fichero.
 *
 * Este módulo es puro (sin imports de expo) para que toda la
 * decisión se pueda probar con los pins reales del catálogo; el
 * gesto completo (selector, hash del fichero, promoción) vive en
 * services/mapPackImporter.ts.
 */

/**
 * Tope de tamaño para un mapa ofrecido desde un fichero: la misma
 * vara que la puerta de packs de conocimiento (512 MB). El mapa
 * firmado más grande que la casa ha publicado es San Diego con
 * 398 MB; el tope deja margen sin permitir que un solo toque llene
 * el teléfono con un fichero de varios GB.
 */
export const MAP_IMPORT_MAX_BYTES = 512 * 1024 * 1024;

/**
 * El tope que de verdad se aplica. Un mapa del catálogo firmado nunca
 * puede ser «demasiado grande»: con el tope fijo, el pack San
 * Diego–Tijuana preparado para la fase 2 (unos 660 MB) se habría podido
 * descargar pero no agregar desde un fichero (N-05, 2026-12-21).
 */
export function mapImportMaxBytes(catalog: readonly CatalogModel[] = MAP_CATALOG): number {
  return Math.max(MAP_IMPORT_MAX_BYTES, ...mapPacks(catalog).map((m) => m.sizeBytes));
}

/**
 * La entrada del catálogo firmado cuyo pin es esta huella, o null
 * si ningún mapa nuestro la nombra. Solo cuentan las entradas que
 * la pantalla de mapas ofrece (mapPacks(): kind «map», formato
 * «mbtiles-raster», no ocultas): un mapa retirado del catálogo no
 * vuelve a entrar por la puerta de ficheros.
 *
 * El parámetro de catálogo es la costura de pruebas, como en
 * packImport.ts: las pruebas inyectan un catálogo de juguete con la
 * huella real de un fichero pequeño; la producción nunca lo pasa y
 * usa el catálogo firmado de la app.
 */
export function catalogMapForHash(
  sha256: string,
  catalog: readonly CatalogModel[] = MAP_CATALOG
): CatalogModel | null {
  if (typeof sha256 !== "string" || !/^[0-9a-fA-F]{64}$/.test(sha256)) return null;
  const wanted = sha256.toLowerCase();
  return mapPacks(catalog).find((m) => m.sha256.toLowerCase() === wanted) ?? null;
}

export type MapInstallKind = "install" | "up-to-date" | "update";

/**
 * Qué hace la puerta con un fichero YA verificado, según los bytes
 * que ocupan hoy el sitio de ese mapa:
 * - «install»: no hay ningún fichero de ese mapa; entra nuevo.
 * - «up-to-date»: lo instalado es byte a byte lo ofrecido; no se
 *   copia nada y se le dice a la persona que ya lo tiene al día.
 * - «update»: hay otro fichero de ese mismo mapa (una versión
 *   anterior): el ofrecido lo sustituye, y la sustitución es la de
 *   promoteVerified — el viejo solo desaparece cuando el nuevo,
 *   ya verificado, está colocado en su sitio.
 */
export function classifyMapInstall(installedSha256: string | null, offeredSha256: string): MapInstallKind {
  if (!installedSha256) return "install";
  return installedSha256.toLowerCase() === offeredSha256.toLowerCase() ? "up-to-date" : "update";
}

/** Por qué la puerta rechaza un fichero (palabra estable, para el registro y la pantalla). */
export type MapImportRejection = "not-signed-by-us" | "not-a-map-pack" | "damaged" | "too-large";
