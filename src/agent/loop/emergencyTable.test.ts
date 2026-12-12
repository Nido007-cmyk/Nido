/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Auditoría 0.1.146 (B-1): la tabla fija de respaldo de la pestaña de
 * Emergencia. Los números que se marcan con un toque deben salir del
 * propio texto comprobado, y el texto debe ser el mismo del chat.
 */
import { describe, expect, it } from "vitest";
import { EMERGENCY_NUMBERS, emergencyFallbackEntries } from "./emergencyTable";
import { emergencyTableTextForRegion } from "./safetyAnswers";

describe("tabla fija de números de emergencia", () => {
  it("sigue teniendo los 8 países, en el mismo orden", () => {
    expect(EMERGENCY_NUMBERS.map((e) => e.code)).toEqual(["US", "PR", "MX", "DO", "CU", "ES", "PT", "BR"]);
  });

  it("cada número marcable está en el texto comprobado de los tres idiomas", () => {
    for (const e of EMERGENCY_NUMBERS) {
      expect(e.dial.length).toBeGreaterThan(0);
      for (const lang of ["es", "en", "pt"] as const) {
        const digits = e.numbers[lang].replace(/-/g, "");
        for (const n of e.dial) expect(digits, `${e.code} ${lang} ${n}`).toMatch(new RegExp(`(^|\\D)${n}(\\D|$)`));
      }
    }
  });

  it.each(["es", "en", "pt"] as const)("%s: el texto del respaldo es el mismo que responde el chat", (lang) => {
    for (const e of emergencyFallbackEntries(lang)) {
      expect(e.text).toBe(emergencyTableTextForRegion(lang, e.code)!.text);
      expect(e.name).toMatch(/^\p{Lu}/u);
    }
  });

  it("los nombres se leen sin preposición ni artículo", () => {
    expect(emergencyFallbackEntries("pt").find((e) => e.code === "BR")!.name).toBe("Brasil");
    expect(emergencyFallbackEntries("en").find((e) => e.code === "US")!.name).toBe("United States");
    expect(emergencyFallbackEntries("es").find((e) => e.code === "DO")!.name).toBe("República Dominicana");
  });
});
