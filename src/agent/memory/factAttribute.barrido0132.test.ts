/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Barrido pre-versión 0.1.132 · clase «paridad trilingüe de
 * formas», hallazgo del barrido en los marcos de nombre:
 *
 * - La alternativa inglesa «'s name is» de los marcos de
 *   mascota y de cónyuge era código muerto: el patrón pedía
 *   un espacio antes del posesivo («my wife 's name is…»)
 *   que el texto real no trae («my wife's name is…» va
 *   pegado). La extracción (rememberRouter) sí captura la
 *   frase; la firma por atributo nunca la firmaba, así que
 *   sus correcciones quedaban fuera de la gobernanza de
 *   A-1. Con apóstrofo recto y con el tipográfico.
 * - La construcción «el nombre de mi esposa es…» / «o nome
 *   da minha esposa é…» no tenía marco en es ni pt (la de
 *   «se llama / se chama» sí): entra con la misma clave.
 */
import { describe, expect, it } from "vitest";
import { factAttribute } from "./factAttribute";

const clave = (t: string) => factAttribute(t)?.key ?? null;

describe("barrido 0.1.132 · «'s name is» firma en inglés como «se llama» en español", () => {
  it("cónyuge: my wife's name is Sarah → name:rel:esposa, de valor único", () => {
    const a = factAttribute("my wife's name is Sarah");
    expect(a?.key).toBe("name:rel:esposa");
    expect(a?.singleValued).toBe(true);
    expect(a?.value).toContain("sarah");
  });
  it("cónyuge con apóstrofo tipográfico: my husband’s name is John", () => {
    expect(clave("my husband’s name is John")).toBe("name:rel:esposo");
  });
  it("mascota: my dog's name is Toby firma su marco", () => {
    expect(factAttribute("my dog's name is Toby")?.key).toBe("name:pet:perro");
  });
  it("controles: is called / se llama / se chama siguen firmando", () => {
    expect(clave("my wife is called Sarah")).toBe("name:rel:esposa");
    expect(clave("mi esposa se llama Carmen")).toBe("name:rel:esposa");
    expect(clave("a minha esposa chama-se Maria")).toBe("name:rel:esposa");
  });
});

describe("barrido 0.1.132 · la construcción «el nombre de…» / «o nome de…» también firma", () => {
  it("es: el nombre de mi esposa es Carmen", () => {
    expect(clave("el nombre de mi esposa es Carmen")).toBe("name:rel:esposa");
  });
  it("pt: o nome da minha esposa é Maria", () => {
    expect(clave("o nome da minha esposa é Maria")).toBe("name:rel:esposa");
  });
  it("control: el teléfono directo firma en los tres idiomas (su construcción larga no es de esta clase)", () => {
    expect(clave("mi teléfono es 555111222")).toBe("noun:phone");
    expect(clave("my phone is 555111222")).toBe("noun:phone");
    expect(clave("o meu telefone é 555111222")).toBe("noun:phone");
  });
});
