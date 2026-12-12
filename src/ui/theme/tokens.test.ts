/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * UI común · tokens/nido.tokens.json es la fuente única del sistema
 * visual, compartida con NIDO PC. Tres guardas:
 * 1. tokens.generated.ts es exactamente lo que el generador produce hoy
 *    desde el JSON (nadie lo edita a mano ni se olvida de regenerar).
 * 2. Cada pareja de contraste que el JSON declara pasa en los dos temas.
 * 3. La huella del JSON es la fijada aquí. El repo de PC fija la misma
 *    en su prueba, así que un cambio de tokens en un solo repo rompe su
 *    prueba hasta que se copia el JSON al otro y se actualizan las dos.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastReport, expected, readTokens, RN_OUT } from "../../../scripts/build-tokens.mjs";
import { daylightTheme, nightGardenTheme } from "./colors";
import { nidoTokens, TOKENS_SHA256 } from "./tokens.generated";

/** Huella sha256 de tokens/nido.tokens.json; la misma en Nido y nido-pc-dev. */
const HUELLA_COMUN = "2f72135abf92946044941b7569ab1ccd37d70cc495702acf21212349bab03675";

describe("UI común · tokens", () => {
  it("tokens.generated.ts coincide con lo que genera el JSON", () => {
    expect(readFileSync(RN_OUT, "utf8")).toBe(expected("rn").text);
  });

  it("cada pareja de contraste declarada pasa en claro y en oscuro", () => {
    const fallos = contrastReport(readTokens().json)
      .filter((r) => !r.ok)
      .map((r) => `${r.mode}: ${r.fg} sobre ${r.bg} = ${r.ratio.toFixed(2)} < ${r.min}`);
    expect(fallos).toEqual([]);
  });

  it("la huella del JSON es la común con PC", () => {
    expect(readTokens().hash).toBe(HUELLA_COMUN);
    expect(TOKENS_SHA256).toBe(HUELLA_COMUN);
  });

  it("los temas de la app usan los tokens con significado", () => {
    expect(daylightTheme.bg.black).toBe(nidoTokens.light.bgPage);
    expect(daylightTheme.text.muted).toBe(nidoTokens.light.textTertiary);
    expect(daylightTheme.border.strong).toBe(nidoTokens.light.borderStrong);
    expect(nightGardenTheme.bg.black).toBe(nidoTokens.dark.bgPage);
    expect(nightGardenTheme.crimson[600]).toBe(nidoTokens.dark.danger);
    expect(nightGardenTheme.crimson[400]).toBe(nidoTokens.dark.dangerText);
  });
});
