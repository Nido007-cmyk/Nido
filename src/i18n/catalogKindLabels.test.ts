/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Guarda del defecto 2b de la 0.1.147 (foto del dueño en su Tab A9+):
 * el chip de tipo de CatalogItemCard pide la etiqueta por clave
 * dinámica `catalogItemCard.kind.${item.kind}` y el mapa solo traía
 * llm/embedding/corpus — speech, vision y projector enseñaban la
 * clave cruda en los tres idiomas. La paridad trilingüe de
 * hygiene.test.ts no lo caza: la clave faltaba en los tres por igual.
 * Esta guarda exige etiqueta presente y no vacía para CADA AssetKind
 * del manifiesto, en en, es y pt.
 */
import { describe, expect, it } from "vitest";
import en from "./locales/en.json";
import es from "./locales/es.json";
import pt from "./locales/pt.json";
import { MODEL_CATALOG, type AssetKind } from "../models/manifest";

// Los valores de AssetKind (src/models/manifest.ts). Si el tipo crece,
// esta lista se extiende con él y la guarda exige su etiqueta.
// La voz Kokoro trajo "tts" (el modelo) y "voice" (cada voz).
const ALL_KINDS: AssetKind[] = ["llm", "embedding", "corpus", "speech", "vision", "projector", "tts", "voice", "map", "mascot", "translator"];
// Mapas sin red: «map» esperaba su primera entrada firmada; el pack de
// Tucson la trajo (0.1.150).
// Complementos de la mascota: «mascot» espera su entrada firmada (mascot-extras).
// Traductor cara a cara: «translator» espera la suya.
const NOT_YET_IN_CATALOG = new Set<AssetKind>(["mascot", "translator"]);

type Locale = typeof en;
const LOCALES: Record<string, Locale> = { en, es, pt };

function kindLabel(locale: Locale, kind: AssetKind): unknown {
  return (locale as { catalogItemCard?: { kind?: Record<string, unknown> } }).catalogItemCard?.kind?.[kind];
}

describe("catalogItemCard.kind: etiqueta para cada AssetKind", () => {
  it("todos los kinds tienen etiqueta no vacía en en, es y pt", () => {
    for (const [name, locale] of Object.entries(LOCALES)) {
      for (const kind of ALL_KINDS) {
        const label = kindLabel(locale, kind);
        expect(typeof label, `${name}: catalogItemCard.kind.${kind} debe existir`).toBe("string");
        expect((label as string).trim().length, `${name}: catalogItemCard.kind.${kind} no puede ir vacía`).toBeGreaterThan(0);
        expect(label, `${name}: catalogItemCard.kind.${kind} no puede ser la clave cruda`).not.toBe(
          `catalogItemCard.kind.${kind}`,
        );
      }
    }
  });

  it("todo kind que el catálogo usa tiene etiqueta en los tres idiomas", () => {
    const used = new Set(MODEL_CATALOG.map((m) => m.kind));
    // El catálogo ejerce hoy todos los kinds salvo los que aún esperan su
    // primera entrada firmada: si uno desaparece del catálogo, la primera
    // prueba sigue exigiendo su etiqueta.
    const expected = ALL_KINDS.filter((k) => !NOT_YET_IN_CATALOG.has(k) || used.has(k));
    expect([...used].sort()).toEqual([...expected].sort());
    for (const kind of used) {
      for (const locale of Object.values(LOCALES)) {
        expect(typeof kindLabel(locale, kind)).toBe("string");
      }
    }
  });
});
