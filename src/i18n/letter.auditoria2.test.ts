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
 * - S-E4: catalogDescriptions.corpus-full decía «~2,4 MB»
 *   y el manifiesto fija el paquete en 2.530.725 B: la cifra
 *   escrita quedaba un 5,2 % POR DEBAJO de la suma real. La
 *   doctrina de la casa para una cifra con «~» es la del
 *   trinquete D-2 de los niveles (manifest.test.ts): nunca
 *   por debajo de la suma real y nunca más de un 5 % por
 *   encima; a un decimal, eso es «~2,6 MB». La otra mitad de
 *   la sospecha (encyclopedia «~169 MB» contra 168.078.441 B
 *   de suma) NO era defecto bajo esa misma doctrina: 169 es
 *   el techo válido, y así se asienta aquí como candado.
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
  const packBytes = (id: string) => MODEL_CATALOG.find((m) => m.id === id)?.sizeBytes ?? 0;
  /** La cifra «~X MB» de una descripción, en bytes decimales. */
  const writtenBytes = (d: string) => {
    const m = d.match(/~([\d.,]+)\s?MB/);
    return m ? Number(m[1].replace(",", ".")) * 1_000_000 : null;
  };
  const honestFigure = (d: string, real: number, nombre: string) => {
    const w = writtenBytes(d);
    expect(w, nombre).not.toBeNull();
    expect(w!, `${nombre}: por debajo de la suma real`).toBeGreaterThanOrEqual(real);
    expect(w!, `${nombre}: más de un 5 % por encima`).toBeLessThanOrEqual(real * 1.05);
  };
  it("corpus-full: la cifra escrita no promete menos de los 2.530.725 B reales", () => {
    expect(packBytes("corpus-full")).toBe(2_530_725);
    const source = MODEL_CATALOG.find((m) => m.id === "corpus-full")?.description ?? "";
    honestFigure(source, 2_530_725, "manifiesto");
    // Desde la 0.1.157 los textos no llevan cifra: la tarjeta enseña al lado el
    // tamaño real («2.4 MiB») y el texto decía otro («~2.6MB»). Si alguna
    // vuelve, tiene que ser honesta.
    for (const [nombre, loc] of LOCALES) {
      const d = (loc as { catalogDescriptions: { "corpus-full": string } }).catalogDescriptions["corpus-full"];
      if (writtenBytes(d) !== null) honestFigure(d, 2_530_725, nombre);
    }
  });
  it("encyclopedia: «~169 MB» es el techo válido de su suma (168.049.769 B) y se queda", () => {
    const tier = TIERS.find((t) => t.id === "encyclopedia");
    const total = (tier?.corpusPackIds ?? []).reduce((s, id) => s + packBytes(id), 0);
    expect(total).toBe(168_049_769);
    honestFigure(tier?.description ?? "", total, "manifiesto");
    for (const [nombre, loc] of LOCALES) {
      const d = (loc as { catalogDescriptions: { encyclopedia: string } }).catalogDescriptions.encyclopedia;
      honestFigure(d, total, nombre);
    }
  });
});
