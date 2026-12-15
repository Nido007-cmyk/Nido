/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría final de PC · F-6: «Guarda una nota titulada
 * Compras con el texto leche» guardaba una nota titulada
 * «titulada Compras con el texto…» (medido en superficie
 * dos veces: afL y af9c1c con «PruebaDeshacer»): la regla
 * de nota no conocía el marco de título explícito y el
 * título salía de las primeras palabras del cuerpo, con
 * el andamiaje dentro. La cura parte el marco
 * «titulada X con el texto Y» (y sus gemelos en/pt) en
 * título y cuerpo antes de derivar el título. Nace en
 * rojo contra la punta 7742b6f de PC; en el móvil, paridad.
 */
import { describe, it, expect } from "vitest";
import { extractToolAction, type ToolAction } from "./toolRouter";

function noteAction(t: string): Extract<ToolAction, { kind: "noteSave" }> {
  const a = extractToolAction(t) as ToolAction;
  if (a?.kind !== "noteSave") throw new Error(`no es noteSave: ${JSON.stringify(a)}`);
  return a;
}

describe("auditoría final · F-6: la nota con título explícito se parte en título y cuerpo", () => {
  it("es: «titulada Compras con el texto …»", () => {
    const a = noteAction("Guarda una nota titulada Compras con el texto leche y pan");
    expect(a.title).toBe("Compras");
    expect(a.body).toBe("leche y pan");
  });

  it("es: la forma medida en la Estación 9", () => {
    const a = noteAction("Guarda una nota titulada PruebaDeshacer con el texto marca");
    expect(a.title).toBe("PruebaDeshacer");
    expect(a.body).toBe("marca");
  });

  it("en: «titled Shopping with the text …»", () => {
    const a = noteAction("Save a note titled Shopping with the text milk and bread");
    expect(a.title).toBe("Shopping");
    expect(a.body).toBe("milk and bread");
  });

  it("pt: «intitulada Compras com o texto …»", () => {
    const a = noteAction("Guarda uma nota intitulada Compras com o texto leite e pão");
    expect(a.title).toBe("Compras");
    expect(a.body).toBe("leite e pão");
  });

  it("es: «con el título «X» que diga: Y» (el resto medido en la segunda auditoría, af21)", () => {
    const a = noteAction("Guarda una nota con el título «Nota sonda F8» que diga: texto de sonda");
    expect(a.title).toBe("Nota sonda F8");
    expect(a.body).toBe("texto de sonda");
  });

  it("es: el mismo marco sin comillas", () => {
    const a = noteAction("Guarda una nota con el título Compras que diga leche y pan");
    expect(a.title).toBe("Compras");
    expect(a.body).toBe("leche y pan");
  });

  it("en: «with the title «X» that says: Y»", () => {
    const a = noteAction("Save a note with the title «Shopping» that says: milk and bread");
    expect(a.title).toBe("Shopping");
    expect(a.body).toBe("milk and bread");
  });

  it("pt: «com o título «X» que diga: Y»", () => {
    const a = noteAction("Guarda uma nota com o título «Compras» que diga: leite e pão");
    expect(a.title).toBe("Compras");
    expect(a.body).toBe("leite e pão");
  });

  it("sin marco de título, la derivación de siempre no cambia", () => {
    const a = noteAction("Guarda una nota con el texto leche y pan");
    expect(a.body).toBe("el texto leche y pan");
    expect(a.title).toBe("el texto leche y pan");
  });
});
