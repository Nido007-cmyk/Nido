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
import { buildNetwork, routeBetween, routeFromNative, type GeoPoint, type RouteOutcome, type StreetGraph, type TravelMode } from "./routing";
import { searchScored, streetIndex, type ScoredHit } from "./search";

export interface PackRouter {
  /**
   * La ruta más rápida entre dos puntos. "superseded": llegó otra petición y
   * esta se dejó; quien la pidió no tiene que hacer nada.
   */
  route(from: GeoPoint, to: GeoPoint, mode: TravelMode): Promise<RouteOutcome | { status: "superseded" }>;
  /** Las calles que casan con lo escrito, las mejores primero. */
  searchStreets(query: string, from: GeoPoint | null, limit: number): Promise<ScoredHit[]>;
}

export async function openNativeRouter(geo: typeof NidoGeo, path: string): Promise<PackRouter> {
  await geo.openStreets(path);
  return {
    async route(from, to, mode) {
      const r = await geo.streetRoute(path, from, to, mode);
      if (r.status === "cancelled") return { status: "superseded" };
      if (r.status !== "ok") return { status: r.status };
      const route = routeFromNative(mode, r.legs, r.points, r.names);
      return route ? { status: "ready", route } : { status: "no-route" };
    },
    async searchStreets(query, from, limit) {
      const hits = await geo.searchStreetNames(path, query, from, limit);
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
    async route(from, to, mode) {
      const mine = ++latest;
      const breathe = makeYielder();
      let left = false;
      const out = await routeBetween(net, from, to, mode, () => {
        if (mine !== latest) left = true;
        return breathe();
      });
      return left ? { status: "superseded" } : out;
    },
    async searchStreets(query) {
      streets ??= streetIndex(graph);
      return searchScored(query, [], streets, (k) => k);
    },
  };
}
