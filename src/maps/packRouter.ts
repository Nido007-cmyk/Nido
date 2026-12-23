/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * packRouter.ts — la red de calles de un pack abierto: rutas y nombres de
 * calle, sin parar la pantalla (2026-12-21).
 *
 * En el teléfono lo hace el motor nativo en su propio hilo (StreetEngine.kt).
 * La versión de aquí usa la misma búsqueda en TypeScript, cediendo el hilo a
 * cada rato: es la de las pruebas y la de un build sin la parte nativa.
 */
import type * as NidoGeo from "nido-geo";
import { makeYielder } from "../models/fileHash";
import { buildNetwork, routeBetween, routeFromNative, withTail, type GeoPoint, type RouteOutcome, type StreetGraph, type TravelMode } from "./routing";
import { searchScored, streetIndex, type ScoredHit } from "./search";

export interface PackRouter {
  /** La ruta más rápida entre dos puntos. Una petición nueva deja a medias la anterior. */
  route(from: GeoPoint, to: GeoPoint, mode: TravelMode): Promise<RouteOutcome>;
  /** Las calles que casan con lo escrito, las mejores primero. */
  searchStreets(query: string, from: GeoPoint | null, limit: number): Promise<ScoredHit[]>;
}

/** `pack` es la llave de la apertura (MN-8, attachStreets), no la ruta del fichero. */
export async function openNativeRouter(geo: typeof NidoGeo, pack: string): Promise<PackRouter> {
  await geo.openStreets(pack);
  return {
    async route(from, to, mode) {
      const r = await geo.streetRoute(pack, from, to, mode);
      if (r.status === "cancelled") return { status: "superseded" };
      if (r.status !== "ok") return { status: r.status };
      const route = routeFromNative(mode, r.legs, r.points, r.names);
      // MN-7: el motor nativo pega el destino a una calle hasta a 1 km, como el de aquí.
      return route ? { status: "ready", route: withTail(route, to) } : { status: "no-route" };
    },
    async searchStreets(query, from, limit) {
      const hits = await geo.searchStreetNames(pack, query, from, limit);
      return hits.map((h) => ({
        score: h.score,
        hit: { kind: "street", name: h.name, lat: h.lat, lon: h.lon, source: "street" as const, distanceM: null },
      }));
    },
  };
}

export function createJsRouter(graph: StreetGraph): PackRouter {
  const net = buildNetwork(graph);
  let streets: ReturnType<typeof streetIndex> | null = null;
  let latest = 0;
  return {
    route(from, to, mode) {
      const mine = ++latest;
      return routeBetween(net, from, to, mode, { breathe: makeYielder(), stopped: () => mine !== latest });
    },
    async searchStreets(query) {
      streets ??= streetIndex(graph);
      return searchScored(query, [], streets, (k) => k);
    },
  };
}
