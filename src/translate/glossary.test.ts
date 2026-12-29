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
  it("solo cuenta donde toca", () => {
    expect(wanted("Este remédio venceu em março.", "pt", "en").sort()).toEqual(["expired", "medicine"]);
    expect(wanted("O nosso time venceu em março.", "pt", "es")).toEqual([]);
    expect(wanted("Leave a tip in cash.", "en", "es")).toEqual(["propina"]);
    expect(wanted("The tip of my finger hurts.", "en", "es")).toEqual([]);
    expect(wanted("Volte depois de amanhã.", "pt", "en")).toEqual(["the day after tomorrow"]);
  });
});
