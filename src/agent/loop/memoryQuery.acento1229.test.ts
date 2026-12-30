import { describe, expect, it } from "vitest";
import { answerMemoryQuery } from "./memoryQuery";

const mem = (relationship: string) => ({ facts: [], people: [{ name: "Carmen", relationship }] }) as unknown as Parameters<typeof answerMemoryQuery>[1];

describe("preguntado sin acento, respondido con él", () => {
  it("mama → mamá", () => {
    expect(answerMemoryQuery("como se llama mi mama?", mem("mamá"), "es")).toBe("Tu mamá se llama Carmen.");
  });
  it("lo que ya lleva acento o es otra palabra se queda como se preguntó", () => {
    expect(answerMemoryQuery("¿cómo se llama mi mamá?", mem("mama"), "es")).toBe("Tu mamá se llama Carmen.");
    expect(answerMemoryQuery("como se llama mi madre?", mem("mamá"), "es")).toBe("Tu madre se llama Carmen.");
  });
});
