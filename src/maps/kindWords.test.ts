/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { kindAsked } from "./kindWords";
import { nearestPlaces, type Place } from "./places";
import { ASKED_SCORE, fold, orderHits, searchScored, type ScoredHit } from "./search";

const here = { lat: 32.52, lon: -117.03 };
const north = (km: number) => here.lat + km / 111;
const place = (kind: string, name: string, km: number): Place => ({ kind, name, lat: north(km), lon: here.lon });
const places = [
  place("hospital", "Florence", 4),
  place("hospital", "Hospital General de Tijuana", 0.8),
  place("hospital", "", 2),
  place("pharmacy", "Hospital Pharmacy", 0.2),
  place("fuel", "Arco", 1),
  place("fuel", "Pemex", 0.5),
  place("police", "", 3),
  place("shelter", "Casa del Migrante", 6),
];
const LABELS = { es: es.mapScreen.poi, en: en.mapScreen.poi, pt: pt.mapScreen.poi } as Record<string, Record<string, string>>;
const label = (l: string) => (k: string) => LABELS[l][k];
/** Lo que llega de la tabla de nombres del mapa: un parque pesa más que un edificio. */
const named = (kind: string, name: string, km: number, score: number): ScoredHit => ({ score, hit: { kind, name, lat: north(km), lon: here.lon, source: "place", distanceM: null } });
const search = (q: string, l = "es", more: ScoredHit[] = []) => orderHits([...searchScored(q, places, [{ name: "Polk Avenue", lat: north(1), lon: here.lon }], label(l)), ...more], here);

describe("si lo que se busca es una clase de lugar, esa clase va primero", () => {
  it("«hospital»: los hospitales, el más cercano primero, y no el parque que empieza igual", () => {
    const park = named("park", "Hospitality Point Park", 32, 3.34);
    for (const [q, l] of [["hospital", "es"], ["Hospitales", "es"], ["hospital", "en"], ["emergency room", "en"], ["hospital", "pt"], ["hosp", "en"]] as const) {
      const hits = search(q, l, [park]);
      expect(hits.slice(0, 3).map((h) => [h.kind, h.name]), `${l} ${q}`).toEqual([["hospital", "Hospital General de Tijuana"], ["hospital", ""], ["hospital", "Florence"]]);
    }
    expect(search("hospital", "es", [park]).at(-1)?.name).toBe("Hospitality Point Park");
  });

  it("con las palabras de la gente, no solo con la de la leyenda", () => {
    for (const [q, l] of [["gasolinera", "es"], ["gasolina", "es"], ["gas station", "en"], ["petrol", "en"], ["posto", "pt"]] as const) {
      expect(search(q, l).slice(0, 2).map((h) => h.name), `${l} ${q}`).toEqual(["Pemex", "Arco"]);
    }
    expect(search("albergue")[0].name).toBe("Casa del Migrante");
  });

  it("al ir escribiendo ya se entiende, y un nombre completo sigue mandando", () => {
    expect(search("poli")[0].kind).toBe("police");
    expect(search("polk")[0].name).toBe("Polk Avenue");
    expect(search("hospital general")[0].name).toBe("Hospital General de Tijuana");
    expect(search("hospital ph")[0].name).toBe("Hospital Pharmacy");
  });

  it("es el mismo orden que el de los botones de cada clase", () => {
    const byButton = nearestPlaces(places, here.lat, here.lon, { kind: "hospital", limit: 6 }).map((p) => p.name);
    expect(search("hospital").slice(0, byButton.length).map((h) => h.name)).toEqual(byButton);
  });
});

describe("las palabras de cada clase", () => {
  it("la palabra de la leyenda siempre es una de ellas, en su idioma", () => {
    const kinds = ["hospital", "pharmacy", "police", "drinking_water", "shelter", "assembly_point", "toilets", "supermarket"];
    for (const l of ["es", "en", "pt"] as const) for (const k of kinds) expect(kindAsked(fold(LABELS[l][k]), l), `${l} ${k}`).toBe(k);
  });

  it("un nombre propio no es una clase", () => {
    for (const q of ["hospitality", "hospital angeles", "polk", "balboa park", "agua caliente", "shelter island"]) expect(kindAsked(q), q).toBeNull();
  });

  it("lo que se pide gana siempre al mejor nombre", () => {
    expect(ASKED_SCORE).toBeGreaterThan(4.4);
  });
});
