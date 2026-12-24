/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { searchNamed, type NamedRow } from "./named";
import { placesFromRows, type Place } from "./places";
import type { ScoredHit } from "./search";
import { createJsRouter, openNativeRouter, type PackRouter } from "./packRouter";
import { decodeGraph } from "./routing";
import type * as SQLite from "expo-sqlite";
import { openSqliteReadOnly, SQLITE_MISSING } from "../utils/openSqlite";
import type { CatalogModel } from "../models/manifest";
import { assetPath, checkModelTrust } from "../models/modelTrust";
import { bytesToBase64, isPng } from "./base64";
import { parseMapPackMeta, type MapPackMeta } from "./mapPackMeta";
import { xyzToTmsRow } from "./tileMath";

export type { PackRouter } from "./packRouter";

/**
 * Mapas sin red: el lector de un pack de mapa (MBTiles). El pack es un
 * SQLite que ya está en el teléfono; se abre solo después de comprobar
 * que sus bytes son los del catálogo firmado (la misma puerta que los
 * modelos), y desde ahí todo es leer del disco: ninguna tesela viene de
 * la red, ni hay red a la que pedirla.
 */

/** Una tesela de más de 1 MiB no es un PNG de mapa: no se enseña. */
const MAX_TILE_BYTES = 1024 * 1024;
/** Teselas guardadas ya convertidas (una pantalla con margen y algo de historial). */
const CACHE_TILES = 64;
/** Presupuesto de la caché en cadenas base64: ~24 MiB retenidos como mucho. */
const MAX_CACHE_BYTES = 24 * 1024 * 1024;
/**
 * MN-2: cuánto se espera tras cada fallo al leer la red de calles antes de
 * volver a leerla. El primero se reintenta enseguida (un fallo pasajero,
 * M-105); tras el último, la red queda por rota hasta que el mapa se abra de
 * nuevo: un fallo que se repite no se relee en cada tecla de la búsqueda.
 */
export const STREETS_RETRY_MS: readonly number[] = [0, 5_000];

export type OpenMapResult =
  | { ok: true; pack: OpenMapPack }
  | { ok: false; reason: "missing" | "untrusted" | "not-a-map-pack" | "error"; detail?: string };

export interface OpenMapPack {
  id: string;
  meta: MapPackMeta;
  /** La tesela como `data:image/png;base64,…`, o null si el pack no la trae. */
  tile(z: number, x: number, y: number): Promise<string | null>;
  /**
   * Los puntos de ayuda del pack (tabla `pois`, constructor 3). Vacío si el
   * pack no la trae o no se puede leer: la lista de lugares no sale.
   */
  places(): Promise<Place[]>;
  /** Busca entre lo que tiene nombre (tabla `named`, constructor 11). Vacío si el pack no la trae. */
  named(query: string, kindLabel: (kind: string) => string, from: { lat: number; lon: number } | null): Promise<ScoredHit[]>;
  /**
   * La red de calles para rutas y nombres (tabla `graph`, constructor 4),
   * ya lista para buscar. null si el pack no la trae o no se puede leer:
   * «Ir» guía en línea recta como antes.
   */
  router(): Promise<PackRouter | null>;
  close(): Promise<void>;
}

/** Caché LRU mínima: un Map conserva el orden de inserción. */
export class TileCache {
  private readonly map = new Map<string, string | null>();
  private bytes = 0;
  constructor(
    private readonly limit: number,
    private readonly byteLimit: number = MAX_CACHE_BYTES,
  ) {}
  get(key: string): string | null | undefined {
    if (!this.map.has(key)) return undefined;
    const v = this.map.get(key) as string | null;
    this.map.delete(key);
    this.map.set(key, v);
    return v;
  }
  set(key: string, value: string | null): void {
    const prev = this.map.get(key);
    if (prev !== undefined) {
      this.bytes -= prev?.length ?? 0;
      this.map.delete(key);
    }
    this.map.set(key, value);
    this.bytes += value?.length ?? 0;
    // M-4 (caza de errores de la casa, 2026-12-16): la cuenta de teselas
    // no bastaba: 64 teselas del máximo permitido (1 MiB, ~1,37 MiB en
    // base64) retenían ~85 MiB. Ahora manda también el presupuesto de
    // bytes; lo que no cabe no se guarda (la tesela se enseña igual).
    while (this.map.size > this.limit || this.bytes > this.byteLimit) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      const v = this.map.get(oldest);
      this.bytes -= v?.length ?? 0;
      this.map.delete(oldest);
    }
  }
  get size(): number {
    return this.map.size;
  }
  /** Bytes retenidos en cadenas base64 (aprox. la longitud total). */
  get byteSize(): number {
    return this.bytes;
  }
}

/** Convierte un BLOB de expo-sqlite (Uint8Array o ArrayBuffer) en bytes. */
function asBytes(blob: unknown): Uint8Array | null {
  if (blob instanceof Uint8Array) return blob;
  if (blob instanceof ArrayBuffer) return new Uint8Array(blob);
  if (Array.isArray(blob)) return Uint8Array.from(blob as number[]);
  return null;
}

type Geo = typeof import("nido-geo");

/** El módulo nativo de mapas, si este build lo trae (el JS basta para las pruebas). */
async function loadGeo(): Promise<Geo | null> {
  try {
    const geo = await import("nido-geo");
    return geo.hasStreets() ? geo : null;
  } catch {
    return null;
  }
}

/** El motor nativo con la llave propia de esta apertura (MN-8), o null si no se puede usar. */
interface NativePack {
  geo: Geo;
  key: string;
}

function attachNative(geo: Geo | null, path: string): NativePack | null {
  if (!geo) return null;
  try {
    return { geo, key: geo.attachStreets(path) };
  } catch (e) {
    console.warn(`[maps] motor nativo sin enganchar: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/**
 * Abre un pack de mapa del catálogo. Nunca lanza: devuelve el motivo
 * si no se puede abrir, para que la pantalla lo diga con palabras.
 */
export async function openMapPack(asset: CatalogModel): Promise<OpenMapResult> {
  if (asset.kind !== "map" || asset.format !== "mbtiles-raster") return { ok: false, reason: "not-a-map-pack" };
  // Los bytes verificados del catálogo actual, o (0.1.151) los de una
  // versión anterior verificados al instalarla: un mapa viejo sigue
  // sirviendo sin red hasta que se actualice. Nada más se abre.
  try {
    const verdict = await checkModelTrust(asset);
    if (!verdict.trusted && !verdict.outdated) {
      return { ok: false, reason: verdict.reason === "missing" ? "missing" : "untrusted", detail: verdict.reason };
    }
  } catch (e) {
    return { ok: false, reason: "untrusted", detail: String(e) };
  }
  let db: SQLite.SQLiteDatabase | null = null;
  try {
    const path = assetPath(asset).replace(/^file:\/\//, "");
    // B-13: en solo lectura, y sin crear un fichero vacío si desapareció tras la puerta.
    db = await openSqliteReadOnly(path);
    const rows = await db.getAllAsync<{ name: string; value: string }>("SELECT name, value FROM metadata");
    const parsed = parseMapPackMeta(Object.fromEntries(rows.map((r) => [String(r.name), String(r.value)])));
    if (!parsed.ok) {
      await db.closeAsync();
      return { ok: false, reason: "not-a-map-pack", detail: parsed.reason };
    }
    // F5-1 (auditoría adversaria 2026-12-21): los conteos que la
    // metadata DECLARA nunca se contrastaban con las tablas, y
    // gobernaban: un pack bien firmado pero mal construido con
    // `nido_pois=0` y la tabla `pois` llena se abría «sin lugares»
    // para siempre. Al abrir se contrastan con COUNT(*) y manda la
    // tabla. Si una tabla no se puede contar (no existe o la lectura
    // falla), manda la metadata como antes: el contraste nunca rompe
    // una apertura que antes funcionaba.
    parsed.meta.poiCount = (await countTableRows(db, "pois")) ?? parsed.meta.poiCount;
    parsed.meta.tileCount = (await countTableRows(db, "tiles")) ?? parsed.meta.tileCount;
    // MN-4: lo mismo con la tabla de nombres (constructor 11): un
    // `nido_named=0` (o sin la clave) con la tabla llena dejaba sin
    // búsqueda por nombre para siempre.
    parsed.meta.namedCount = (await countTableRows(db, "named")) ?? parsed.meta.namedCount;
    return { ok: true, pack: makePack(asset.id, db, parsed.meta, path, attachNative(await loadGeo(), path)) };
  } catch (e) {
    if (db) {
      try {
        await db.closeAsync();
      } catch {
        /* cerrar tras un fallo de apertura es de mejor esfuerzo */
      }
    }
    if (e instanceof Error && e.message === SQLITE_MISSING) return { ok: false, reason: "missing", detail: e.message };
    return { ok: false, reason: "error", detail: e instanceof Error ? e.message : String(e) };
  }
}

/** COUNT(*) de una tabla del pack, o null si no se puede contar. */
async function countTableRows(db: SQLite.SQLiteDatabase, table: "pois" | "tiles" | "named"): Promise<number | null> {
  try {
    const row = await db.getFirstAsync<{ n: unknown }>(`SELECT COUNT(*) AS n FROM ${table}`);
    const n = typeof row?.n === "number" ? row.n : Number(row?.n);
    return Number.isInteger(n) && n >= 0 ? n : null;
  } catch {
    return null; // silencio-justificado: sin conteo manda la metadata, como antes de F5-1
  }
}

function makePack(id: string, db: SQLite.SQLiteDatabase, meta: MapPackMeta, path: string, native: NativePack | null): OpenMapPack {
  const cache = new TileCache(CACHE_TILES);
  const inflight = new Map<string, Promise<string | null>>();
  let closed = false;

  async function read(z: number, x: number, y: number): Promise<string | null> {
    // Leer y pasar a base64 en nativo: en JavaScript cada imagen paraba la
    // pantalla unos milisegundos, y una pantalla son decenas.
    if (native) {
      try {
        return await native.geo.mapTile(native.key, z, x, xyzToTmsRow(z, y));
      } catch (e) {
        console.warn(`[maps] lectura nativa de ${z}/${x}/${y}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    const row = await db.getFirstAsync<{ tile_data: unknown }>(
      "SELECT tile_data FROM tiles WHERE zoom_level = ? AND tile_column = ? AND tile_row = ?",
      [z, x, xyzToTmsRow(z, y)]
    );
    const bytes = row ? asBytes(row.tile_data) : null;
    if (!bytes || bytes.length === 0 || bytes.length > MAX_TILE_BYTES || !isPng(bytes)) return null;
    return `data:image/png;base64,${bytesToBase64(bytes)}`;
  }

  let placesPromise: Promise<Place[]> | null = null;
  let routerPromise: Promise<PackRouter | null> | null = null;
  // MN-2: fallos seguidos de la red de calles y desde cuándo se puede volver a probar.
  let streetFailures = 0;
  let streetRetryAt = 0;
  const searching = new Set<Promise<ScoredHit[]>>();

  return {
    id,
    meta,
    places() {
      if (closed || !meta.poiCount) return Promise.resolve([]);
      if (!placesPromise) {
        // Tope de seguridad: un pack de una ciudad trae cientos o miles.
        placesPromise = db
          .getAllAsync<{ kind: unknown; name: unknown; lat: unknown; lon: unknown }>(
            "SELECT kind, name, lat, lon FROM pois LIMIT 50000"
          )
          .then((rows) => placesFromRows(rows))
          .catch((e: unknown) => {
            console.warn(`[maps] lugares de ${id} ilegibles: ${e instanceof Error ? e.message : String(e)}`);
            // M-105: el degradado es de este intento, no para siempre:
            // la promesa se des-cachea y el siguiente llamante reintenta.
            placesPromise = null;
            return [];
          });
      }
      return placesPromise;
    },
    async named(query, kindLabel, from) {
      if (closed || !meta.namedCount) return [];
      const search = searchNamed((sql, params) => db.getAllAsync<NamedRow>(sql, params), query, kindLabel, from).catch((e: unknown) => {
        console.warn(`[maps] nombres de ${id} ilegibles: ${e instanceof Error ? e.message : String(e)}`);
        return [];
      });
      searching.add(search);
      return search.finally(() => searching.delete(search));
    },
    router() {
      if (closed || !meta.graphVersion) return Promise.resolve(null);
      if (meta.graphVersion !== 1) return Promise.resolve(null);
      if (!routerPromise) {
        // MN-2: con fallos seguidos se espera (o, tras el último, ya no se
        // relee): leer y montar la red entera son decenas de megas.
        if (streetFailures > STREETS_RETRY_MS.length || Date.now() < streetRetryAt) return Promise.resolve(null);
        const opening: Promise<PackRouter> = native
          ? openNativeRouter(native.geo, native.key)
          : db.getAllAsync<{ name: unknown; data: unknown }>("SELECT name, data FROM graph").then((rows) => {
              const parts: Record<string, Uint8Array> = {};
              for (const r of rows) {
                const bytes = asBytes(r.data);
                if (typeof r.name === "string" && bytes) parts[r.name] = bytes;
              }
              return createJsRouter(decodeGraph(parts));
            });
        routerPromise = opening.then(
          (r) => {
            streetFailures = 0;
            return r;
          },
          (e: unknown) => {
            streetFailures++;
            const wait = STREETS_RETRY_MS[streetFailures - 1];
            console.warn(
              `[maps] red de calles de ${id} ilegible (${streetFailures}.º fallo${wait === undefined ? ", no se reintenta hasta reabrir el mapa" : ""}): ${e instanceof Error ? e.message : String(e)}`
            );
            // M-105: como en places(), el fallo pasajero no se cachea; MN-2:
            // pero el siguiente intento espera, y tras el último no lo hay.
            streetRetryAt = wait === undefined ? Number.POSITIVE_INFINITY : Date.now() + wait;
            routerPromise = null;
            return null;
          }
        );
      }
      return routerPromise;
    },
    async tile(z, x, y) {
      if (closed || z < meta.minZoom || z > meta.maxZoom) return null;
      const key = `${z}/${x}/${y}`;
      const hit = cache.get(key);
      if (hit !== undefined) return hit;
      const pending = inflight.get(key);
      if (pending) return pending;
      const p = read(z, x, y)
        .catch((e: unknown) => {
          console.warn(`[maps] tesela ${key} de ${id} ilegible: ${e instanceof Error ? e.message : String(e)}`);
          return null;
        })
        .then((v) => {
          inflight.delete(key);
          if (!closed) cache.set(key, v);
          return v;
        });
      inflight.set(key, p);
      return p;
    },
    async close() {
      if (closed) return;
      closed = true;
      // M-104: antes de cerrar la base se asienta todo lo que el pack
      // tiene en vuelo (teselas, lugares, red de calles): una lectura
      // en curso no debe tocar una base ya cerrada. Las lecturas que
      // lleguen tras `closed` ya devuelven vacío por su cuenta.
      await Promise.allSettled([...inflight.values(), ...searching, placesPromise, routerPromise].filter(Boolean));
      // MN-8: suelta solo lo de esta apertura; otra del mismo fichero sigue con lo suyo.
      await native?.geo.closeStreets(native.key);
      try {
        await db.closeAsync();
      } catch {
        /* cerrar es de mejor esfuerzo: la conexión es propia de esta pantalla */
      }
    },
  };
}
