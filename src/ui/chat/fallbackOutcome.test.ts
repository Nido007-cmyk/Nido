import { describe, it, expect } from "vitest";
import { fallbackOutcome } from "./fallbackOutcome";

describe("resultado del turno tras el respaldo", () => {
  it("con respuesta del respaldo es «Bien», no «Falló»", () => {
    expect(fallbackOutcome(false, "1. Construir un fuerte con mantas.")).toBe("success");
  });
  it("sin respuesta sigue siendo «Falló»", () => {
    expect(fallbackOutcome(false, "   ")).toBe("failure");
  });
  it("si la persona lo detuvo es «Cancelada»", () => {
    expect(fallbackOutcome(true, "algo a medias")).toBe("cancelled");
  });
});
