/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.132 · auditoría profesional n.º 2,
 * sospechas de letra resueltas en el barrido pre-versión,
 * siempre contra el manifiesto y la superficie, nunca contra
 * otra letra:
 *
 * - S-E2: el paso de guía que lleva a crear un respaldo
 *   nombraba «Backup» en los tres idiomas. En la superficie,
 *   el grupo se llama «Backup» en en y pt pero «Respaldo» en
 *   es (settingsGroups.backup): la guía en español nombraba
 *   una sección que no existe con ese nombre.
 * - S-E4: una cifra con «~» de una descripción nunca queda por
 *   debajo del tamaño real ni más de un 5 % por encima
 *   (trinquete D-2). La tarjeta enseña al lado el tamaño de
 *   verdad, así que hoy los textos de los niveles no llevan
 *   cifra; si alguna vuelve, tiene que ser honesta.
 */
import { describe, expect, it } from "vitest";
import { MODEL_CATALOG, TIERS } from "../models/manifest";
import es from "./locales/es.json";
import en from "./locales/en.json";
import pt from "./locales/pt.json";

const LOCALES = [["es", es], ["en", en], ["pt", pt]] as const;

describe("0.1.132 S-E2 · la guía nombra la sección de respaldo como se llama en pantalla", () => {
  it("cada idioma usa el nombre de su propio settingsGroups.backup", () => {
    for (const [nombre, loc] of LOCALES) {
      const l = loc as {
        settingsGroups: { backup: string };
        guide: { modules: Array<{ lessons: Array<{ steps: string[] }> }> };
      };
      const step = l.guide.modules[4].lessons[2].steps[0];
      expect(step, nombre).toContain(`→ ${l.settingsGroups.backup} →`);
    }
  });
});

describe("0.1.132 S-E4 · las cifras de catálogo cumplen la doctrina del «~» (trinquete D-2)", () => {
  /** La cifra «~X MB» de una descripción, en bytes decimales. */
  const writtenBytes = (d: string) => {
    const m = d.match(/~([\d.,]+)\s?MB/);
    return m ? Number(m[1].replace(",", ".")) * 1_000_000 : null;
  };
  it("cada nivel del asistente: sin cifra, o con una que no promete menos de lo que baja", () => {
    for (const tier of TIERS) {
      const real = tier.corpusPackIds.reduce((sum, id) => sum + (MODEL_CATALOG.find((m) => m.id === id)?.sizeBytes ?? 0), 0);
      const texts = [["manifiesto", tier.description] as const, ...LOCALES.map(([l, loc]) => [l, loc.catalogDescriptions[tier.id]] as const)];
      for (const [where, text] of texts) {
        expect(text, `${tier.id} ${where}`).toBeTruthy();
        const w = writtenBytes(text);
        if (w === null) continue;
        expect(w, `${tier.id} ${where}: por debajo de la suma real`).toBeGreaterThanOrEqual(real);
        expect(w, `${tier.id} ${where}: más de un 5 % por encima`).toBeLessThanOrEqual(real * 1.05);
      }
    }
  });
});
