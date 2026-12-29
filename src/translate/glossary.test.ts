/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { GLOSSARY, termsIn } from "./glossary";

const wanted = (s: string, a: "es" | "en" | "pt", b: "es" | "en" | "pt") => termsIn(s, a, b).map((x) => x.wanted);

describe("el glosario", () => {
  it("ninguna palabra lleva a dos sitios, y ninguna sale con la marca", () => {
    for (const l of ["es", "en", "pt"] as const) {
      const all = GLOSSARY.flatMap((g) => g[l].filter((w) => !w.startsWith("=")).map((w) => w.toLowerCase()));
      expect(all.filter((w, i) => all.indexOf(w) !== i)).toEqual([]);
      for (const g of GLOSSARY) expect(g[l][0]!.length).toBeGreaterThan(1);
    }
  });
  it("lo que en una charla dice otra cosa no se toca", () => {
    for (const s of ["I'm cold and I'm fine.", "There is glass in the tip of my finger.", "He was shot.", "My hearing is bad.", "I need a period of rest."]) expect(wanted(s, "en", "es"), s).toEqual([]);
    expect(wanted("O nosso time venceu em março.", "pt", "es")).toEqual([]);
    expect(wanted("A pressão está alta.", "pt", "en")).toEqual([]);
  });
  it("las palabras que engañan salen con la suya", () => {
    expect(wanted("Este remédio venceu em março.", "pt", "en")).toEqual(["expired"]);
    expect(wanted("Necesito la receta para la cita.", "es", "en").sort()).toEqual(["appointment", "prescription"]);
    expect(wanted("Estou tonto e o carro está na oficina.", "pt", "es").sort()).toEqual(["mareado", "taller mecánico"]);
    expect(wanted("Leave a tip in cash.", "en", "es").sort()).toEqual(["en efectivo", "propina"]);
  });
});
