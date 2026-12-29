/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { MAX_KIT_ITEMS } from "./family";
import { starterKit, waterLitres } from "./starterKit";

const all = { people: 4, baby: true, children: true, pets: true };

describe("la lista para empezar", () => {
  it("un galón por persona y día, tres días, siempre hacia arriba", () => {
    expect(waterLitres(1)).toBe(12);
    expect(waterLitres(4)).toBe(46);
    expect(starterKit(all)[0]).toEqual({ item: "water", amount: { unit: "litres", n: 46 } });
  });
  it("lo del bebé, los niños y las mascotas, solo si los hay", () => {
    const only = starterKit({ people: 1, baby: false, children: false, pets: false }).map((x) => x.item);
    for (const x of ["formula", "diapers", "games", "petFood"]) expect(only).not.toContain(x);
    expect(starterKit(all).map((x) => x.item)).toEqual(expect.arrayContaining(["formula", "diapers", "games", "petFood"]));
  });
  it("cabe en la mochila y cada cosa tiene nombre en las tres lenguas", () => {
    expect(starterKit(all).length).toBeLessThan(MAX_KIT_ITEMS);
    for (const l of [es, en, pt]) for (const { item } of starterKit(all)) {
      const name = (l.family.kit.list as Record<string, string>)[item]!;
      expect(name).toBeTruthy();
      expect(name.length).toBeLessThanOrEqual(60);
    }
  });
  it("un número imposible de personas no hace una lista imposible", () => {
    expect(starterKit({ ...all, people: 0 })[0]!.amount!.n).toBe(12);
    expect(starterKit({ ...all, people: 900 })[0]!.amount!.n).toBe(waterLitres(12));
  });
});
