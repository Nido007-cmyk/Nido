/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * El censo de reglas por idioma (auditoría 0.1.146, A-04): el repo real
 * pasa, y cada clase de hueco que la casa encontró hace fallar.
 */
import { describe, expect, it } from "vitest";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { censusOf, checkCensus, routerCensus } from "./check-rule-census.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("censo de reglas por idioma", () => {
  it("el repo real está en paridad (salvo asimetrías declaradas)", () => {
    expect(checkCensus(routerCensus(root))).toEqual([]);
  });

  it("cuenta con el árbol sintáctico, no con el texto (comillas dentro de patrones)", () => {
    const src = `const R = [ { re: /"lang: \\"es\\""/, lang: "es" }, { re: /'x'/, lang: "en" }, { re: /x/, lang: "pt" } ];`;
    expect(censusOf("x.ts", src)).toEqual({ R: { es: 1, en: 1, pt: 1 } });
  });

  it("el hueco de la casa (NIDO_SEND pt 5 frente a 9) falla", () => {
    const p = checkCensus({ "toolRouter.ts:NIDO_SEND_RULES": { es: 9, en: 9, pt: 5 } }, {});
    expect(p.join("\n")).toMatch(/NIDO_SEND_RULES: sin paridad/);
  });

  it("un idioma sin ninguna regla falla", () => {
    expect(checkCensus({ "a.ts:T": { es: 1, en: 1 } }, {}).join("\n")).toMatch(/sin reglas en pt/);
  });

  it("tocar una tabla con asimetría declarada obliga a revisarla", () => {
    const d = { "a.ts:T": { counts: { es: 1, en: 2, pt: 1 }, why: "orden" } };
    expect(checkCensus({ "a.ts:T": { es: 1, en: 2, pt: 1 } }, d)).toEqual([]);
    expect(checkCensus({ "a.ts:T": { es: 1, en: 3, pt: 1 } }, d).join("\n")).toMatch(/distinto del declarado/);
  });

  it("una declaración huérfana falla", () => {
    const d = { "a.ts:Gone": { counts: { es: 1, en: 1, pt: 1 }, why: "x" } };
    expect(checkCensus({}, d).join("\n")).toMatch(/ya no existe/);
  });
});
