/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Dos mapas vecinos que se solapan, como los de Cuba: «el hospital más
 * cercano» se busca primero en el que deja a la persona más lejos del borde, y
 * después en los demás que haya en el teléfono (neighbourPlaces). Con el más pequeño, en Pinar del Río salía
 * uno a kilómetros teniendo otro al lado, en el mapa vecino.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogModel } from "../../models/manifest";
import { setPhoneFormat } from "../../utils/phoneFormat";
import { readMapQuestion } from "./mapQuestion";
import { answerMapQuestion, type MapDeps } from "./mapTurn";

const pack = (id: string, mapBounds: [number, number, number, number]) => ({ id, label: id, kind: "map", format: "mbtiles-raster", mapBounds }) as unknown as CatalogModel;
const PEQUENO = pack("map-cuba-pequeno", [-84.48, 22.02, -83.64, 22.78]);
const GRANDE = pack("map-cuba-grande", [-83.86, 22.08, -82.7, 23.06]);

vi.mock("../../maps/mapPacks", async (original) => ({
  ...(await original<typeof import("../../maps/mapPacks")>()),
  mapPacks: () => [PEQUENO, GRANDE],
}));

const HERE = { lat: 22.417, lon: -83.698 };
function deps(installed: string[]): MapDeps & { opened: string[] } {
  const opened: string[] = [];
  return {
    opened,
    locate: async () => ({ ok: true, ...HERE, accuracyM: 5 }),
    installed: async (a) => installed.includes(a.id),
    openPack: async (a) => {
      opened.push(a.id);
      return { places: async () => [{ kind: "hospital", name: `Hospital de ${a.id}`, lat: 22.42, lon: -83.69 }], named: async () => [], router: async () => null, close: async () => undefined } as never;
    },
    label: (k) => k,
    mapName: (a) => a.id,
  };
}
const ask = (d: MapDeps) => answerMapQuestion(readMapQuestion("hospital más cercano", "es")!, d);

beforeEach(() => setPhoneFormat({ region: "MX", clock24: false }));

describe("el hospital más cercano entre dos mapas que se solapan", () => {
  it("con los dos en el teléfono, busca en el que deja a la persona más adentro", async () => {
    const d = deps([PEQUENO.id, GRANDE.id]);
    expect((await ask(d)).text).toContain("Hospital de map-cuba-grande");
    // El vecino se mira después, por si trae uno más cerca; el mismo hospital no sale dos veces.
    expect(d.opened).toEqual([GRANDE.id, PEQUENO.id]);
    expect((await ask(d)).text).not.toContain("Hospital de map-cuba-pequeno");
  });
  it("con uno solo, busca en el que hay", async () => {
    const d = deps([PEQUENO.id]);
    expect((await ask(d)).text).toContain("Hospital de map-cuba-pequeno");
  });
  it("sin ninguno, propone bajar el que deja a la persona más adentro", async () => {
    const a = await ask(deps([]));
    expect(a.text).toContain("map-cuba-grande");
    expect(a.text).not.toContain("map-cuba-pequeno");
  });
});
