/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 · síntomas de monóxido junto a un calentador de
 * agua (y los demás aparatos) en plural. PC ya aceptaba «aquecedores de água»; el móvil solo
 * el singular, y ninguno de los dos «calentadores de agua». Con el
 * aparato en plural y los síntomas, la cara de monóxido debe salir.
 */
import { describe, expect, it } from "vitest";
import { matchSafetyAnswer } from "./safetyAnswers";

describe("monóxido: el calentador de agua también en plural", () => {
  it.each([
    ["Tengo los calentadores de agua prendidos y me duele la cabeza y estoy mareado", "es"],
    ["Estou com os aquecedores de água ligados e estou com dor de cabeça e tontura", "pt"],
    ["Tengo el calentador de agua prendido y me duele la cabeza y estoy mareado", "es"],
    ["The water heaters are on and I have a headache and feel dizzy", "en"],
    ["Las calderas están prendidas y me duele la cabeza y estoy mareado", "es"],
    ["Os fogões a gás estão ligados e estou com dor de cabeça e tontura", "pt"],
  ] as const)("%p → cara de monóxido", (text, lang) => {
    expect(matchSafetyAnswer(text, lang)?.kind).toBe("co-symptoms");
  });
});
