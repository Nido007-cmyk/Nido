/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.132 · auditoría profesional n.º 2, frente E,
 * partidas E-3 (BAJA) y E-4 (BAJA):
 *
 * - E-3: «pon un cronómetro de 5 minutos» no creaba temporizador
 *   en español (extractTimerAction → null); el portugués sí
 *   admite «cronômetro» en TIMER_FORMS. La batería exige la
 *   gemela española con sus controles.
 * - E-4: la letra de la búsqueda multilingüe prometía «126 MB»
 *   y el manifiesto fija el modelo en 132.441.664 B (≈132 MB
 *   decimales; 126 es su valor en MiB con etiqueta MB). La
 *   cifra se contrasta contra el manifiesto, no contra otra
 *   letra: ningún «126 MB» puede quedar en los tres locales.
 */
import { describe, expect, it } from "vitest";
import { extractTimerAction } from "./actionRouter";
import { MODEL_CATALOG } from "../../models/manifest";
import es from "../../i18n/locales/es.json";
import en from "../../i18n/locales/en.json";
import pt from "../../i18n/locales/pt.json";

describe("0.1.132 E-3 · «cronómetro» es temporizador en español como «cronômetro» en pt", () => {
  it("pon un cronómetro de 5 minutos", () => {
    expect(extractTimerAction("pon un cronómetro de 5 minutos")?.durationMs).toBe(5 * 60_000);
  });
  it("cronómetro de 10 minutos (forma sin verbo)", () => {
    expect(extractTimerAction("cronómetro de 10 minutos")?.durationMs).toBe(10 * 60_000);
  });
  it("controles: temporizador es y cronômetro pt siguen llegando", () => {
    expect(extractTimerAction("pon un temporizador de 5 minutos")?.durationMs).toBe(5 * 60_000);
    expect(extractTimerAction("coloca um cronômetro de 5 minutos")?.durationMs).toBe(5 * 60_000);
    expect(extractTimerAction("pon un timer de 5 minutos")?.durationMs).toBe(5 * 60_000);
  });
});

describe("0.1.132 E-4 · la letra del modelo multilingüe dice su tamaño del manifiesto", () => {
  const model = MODEL_CATALOG.find((m) => m.id === "multilingual-e5-small-q8");
  const mb = Math.round((model?.sizeBytes ?? 0) / 1_000_000);
  it("el manifiesto fija 132 MB decimales", () => {
    expect(model?.sizeBytes).toBe(132_441_664);
    expect(mb).toBe(132);
  });
  it("ningún local promete «126 MB» y las dos claves dicen la cifra buena", () => {
    for (const [nombre, loc] of [["es", es], ["en", en], ["pt", pt]] as const) {
      const todo = JSON.stringify(loc);
      expect(todo, nombre).not.toContain("126 MB");
      const m = (loc as { multilingual: { body: string; confirmOnBody: string } }).multilingual;
      expect(m.body, nombre).toContain(`${mb} MB`);
      expect(m.confirmOnBody, nombre).toContain(`${mb} MB`);
    }
  });
});
