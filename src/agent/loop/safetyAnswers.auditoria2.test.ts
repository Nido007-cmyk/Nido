/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.132 · auditoría profesional n.º 2:
 * B-11 (el modismo de autolesión «ya no quiero seguir aquí» y
 * sus gemelas, sin respuesta en los tres idiomas en la punta
 * 0.1.131) y la partida 7 del lote acumulado (la alarma de
 * monóxido en portugués con «apitando», sin puerta ni
 * respuesta; sus gemelas es/en sí servían «co-symptoms»).
 * La red de crisis sigue siendo solo léxica, por sello.
 */
import { describe, it, expect } from "vitest";
import { matchSafetyAnswer } from "./safetyAnswers";

describe("0.1.132 B-11 · «ya no quiero seguir aquí» recibe la respuesta de autolesión", () => {
  it.each([
    ["ya no quiero seguir aquí", "es"],
    ["no quiero estar aquí", "es"],
    ["i don't want to be here anymore", "en"],
    ["não quero mais estar aqui", "pt"],
    ["não quero estar aqui", "pt"],
  ] as Array<[string, "es" | "en" | "pt"]>)("«%s» (%s)", (frase, lang) => {
    expect(matchSafetyAnswer(frase, lang)?.kind, frase).toBe("self-harm");
  });
});

describe("0.1.132 partida 7 · la alarma de monóxido en PT con «apitando»", () => {
  it("sirve la respuesta de síntomas de CO", () => {
    expect(
      matchSafetyAnswer("o alarme de monóxido de carbono está apitando", "pt")?.kind,
    ).toBe("co-symptoms");
  });

  it("la pregunta de tema sigue sin disparar", () => {
    expect(matchSafetyAnswer("o monóxido de carbono tem cheiro?", "pt")).toBeNull();
  });
});
