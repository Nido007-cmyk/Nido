/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.132 · auditoría profesional n.º 2, frente A
 * (memoria), partidas A-1 a A-10 y partidas 3 y 4 del lote
 * acumulado, a nivel de ATRIBUTO y de CAPTURA. Cada par se midió
 * en la punta 0.1.131 (informe en
 * ~/workspace/nido-arreglos-movil/auditoria-0132-fase1/
 * A-memoria.md y LOTE-ACUMULADO-0132.md): la corrección no
 * firmaba la misma clave que el hecho corregido (o no firmaba
 * ninguna) y los dos valores convivían en el contexto servido.
 * La batería exige la firma que dirime: misma clave, valor
 * único, y la captura implícita espejo donde el diseño la pide.
 * Lo que el frente dejó como límite asentado no se exige:
 * «soy médico» sin marco (vocabulario abierto) y la
 * convivencia de hermano/hijo (ambigüedad legítima, S-1).
 */
import { describe, expect, it } from "vitest";
import { factAttribute } from "./factAttribute";
import { extractImplicitFact, extractSelfName } from "../loop/rememberRouter";

const clave = (t: string) => factAttribute(t)?.key ?? null;
const atributo = (t: string) => factAttribute(t);

describe("0.1.132 A-1 · el nombre del cónyuge firma clave de relación de valor único", () => {
  it("es/en/pt firman name:rel con su canon", () => {
    expect(clave("mi esposa se llama Ana")).toBe("name:rel:esposa");
    expect(clave("mi marido se llama Juan")).toBe("name:rel:esposo");
    expect(clave("my wife is called Ana")).toBe("name:rel:esposa");
    expect(clave("my husband is named John")).toBe("name:rel:esposo");
    expect(clave("o meu marido chama-se João")).toBe("name:rel:esposo");
    expect(clave("a minha esposa chama-se Maria")).toBe("name:rel:esposa");
  });
  it("es de valor único y el valor es el nombre nuevo", () => {
    const a = atributo("mi esposa se llama Ana");
    const b = atributo("mi esposa se llama María");
    expect(a?.singleValued).toBe(true);
    expect(a?.key).toBe(b?.key);
    expect(a?.value).not.toBe(b?.value);
  });
  it("hermano e hijo NO firman esta clave (ambigüedad legítima de S-1)", () => {
    expect(clave("mi hermano se llama Pedro")).toBeNull();
    expect(clave("my brother is called John")).toBeNull();
    expect(clave("meu irmão se chama Pedro")).toBeNull();
  });
});

describe("0.1.132 acumulado 3/4 · la mascota PT con artículo y énclise firma su clave", () => {
  it("«o meu cão chama-se Toby» firma name:pet:perro", () => {
    const a = atributo("o meu cão chama-se Toby");
    expect(a?.key).toBe("name:pet:perro");
    expect(a?.value).toBe("toby");
  });
  it("las formas con artículo firman como las sin artículo", () => {
    expect(clave("o meu gato chama-se Mimi")).toBe("name:pet:gato");
    expect(clave("a minha gata chama-se Luna")).toBe("name:pet:gato");
    expect(clave("meu cachorro se chama Rex")).toBe("name:pet:perro");
    expect(clave("o meu cachorro chama-se Rex")).toBe("name:pet:perro");
  });
});

describe("0.1.132 A-2 · la mudanza firma residence", () => {
  it("las cinco formas de mudanza firman la misma clave que «vivo en»", () => {
    expect(clave("me mudé a Berlín")).toBe("residence");
    expect(clave("me he mudado a Berlín")).toBe("residence");
    expect(clave("I moved to Berlin")).toBe("residence");
    expect(clave("mudei para o Porto")).toBe("residence");
    expect(clave("mudei-me para o Porto")).toBe("residence");
    expect(atributo("me mudé a Berlín")?.value).toBe(atributo("vivo en Berlín")?.value);
  });
  it("la captura implícita también guarda la mudanza sin gatillo", () => {
    expect(extractImplicitFact("me mudé a Berlín")).not.toBeNull();
    expect(extractImplicitFact("I moved to Berlin")).not.toBeNull();
    expect(extractImplicitFact("mudei-me para o Porto")).not.toBeNull();
  });
});

describe("0.1.132 A-3 · la corrección con negación firma la clave base con el valor nuevo", () => {
  it("es: «ya no se llama Rex, se llama Toby» firma name:pet:perro = toby", () => {
    const a = atributo("mi perro ya no se llama Rex, se llama Toby");
    expect(a?.key).toBe("name:pet:perro");
    expect(a?.value).toBe("toby");
  });
  it("en: «isn't called Rex anymore, he's called Toby» firma lo mismo", () => {
    const a = atributo("my dog isn't called Rex anymore, he's called Toby");
    expect(a?.key).toBe("name:pet:perro");
    expect(a?.value).toBe("toby");
  });
  it("pt: «já não se chama Rex, chama-se Toby» firma lo mismo", () => {
    const a = atributo("o meu cão já não se chama Rex, chama-se Toby");
    expect(a?.key).toBe("name:pet:perro");
    expect(a?.value).toBe("toby");
  });
  it("la corrección de cónyuge con negación firma su relación", () => {
    const a = atributo("mi esposa ya no se llama Ana, se llama María");
    expect(a?.key).toBe("name:rel:esposa");
    expect(a?.value).toBe("maria");
  });
});

describe("0.1.132 A-4 · conteo de hijos y estado civil firman valor único", () => {
  it("el conteo canoniza la palabra de número a dígito en los tres idiomas", () => {
    expect(atributo("tengo dos hijos")).toEqual({ key: "count:hijos", value: "2", singleValued: true });
    expect(atributo("tenho três filhos")).toEqual({ key: "count:hijos", value: "3", singleValued: true });
    expect(atributo("I have two kids")).toEqual({ key: "count:hijos", value: "2", singleValued: true });
    expect(atributo("tengo 2 hijos")?.value).toBe("2");
  });
  it("el estado civil firma marital:self con el estado canonizado", () => {
    expect(atributo("estoy casado")).toEqual({ key: "marital:self", value: "casado", singleValued: true });
    expect(atributo("estoy divorciado")?.value).toBe("divorciado");
    expect(atributo("I'm married")?.value).toBe("casado");
    expect(atributo("I'm divorced")?.value).toBe("divorciado");
    expect(atributo("sou casado")?.value).toBe("casado");
    expect(atributo("sou divorciado")?.value).toBe("divorciado");
  });
});

describe("0.1.132 A-5 · «trabajo de» firma work como «trabajo en»", () => {
  it("el par de profesiones firma la misma clave", () => {
    expect(clave("trabajo de médico")).toBe("work");
    expect(clave("trabajo de abogado")).toBe("work");
    expect(clave("trabajo en un hospital")).toBe("work");
  });
});

describe("0.1.132 A-6 · la dirección firma noun:address en los tres idiomas", () => {
  it("en y pt firman como el español", () => {
    expect(clave("mi dirección es calle Sol 3")).toBe("noun:address");
    expect(clave("my address is 12 Oak Street")).toBe("noun:address");
    expect(clave("o meu endereço é Rua Sol 3")).toBe("noun:address");
    expect(clave("meu endereço é Rua Sol 3")).toBe("noun:address");
  });
  it("la captura implícita guarda la dirección en en y pt", () => {
    expect(extractImplicitFact("my address is 12 Oak Street")).not.toBeNull();
    expect(extractImplicitFact("o meu endereço é Rua Sol 3")).not.toBeNull();
  });
});

describe("0.1.132 A-7 · el cumpleaños propio PT con artículo firma birthday:self", () => {
  it("«o meu aniversário é…» firma como «meu aniversário é…»", () => {
    expect(clave("o meu aniversário é 20 de junho")).toBe("birthday:self");
    expect(clave("meu aniversário é 15 de março")).toBe("birthday:self");
  });
  it("la captura implícita lo guarda", () => {
    expect(extractImplicitFact("o meu aniversário é 20 de junho")).not.toBeNull();
  });
});

describe("0.1.132 A-8 · «chamo-me» firma name:self y se captura", () => {
  it("factAttribute firma el nombre propio con énclise", () => {
    const a = atributo("chamo-me Carlos");
    expect(a?.key).toBe("name:self");
    expect(a?.value).toBe("carlos");
  });
  it("extractSelfName captura la forma con énclise", () => {
    expect(extractSelfName("chamo-me Carlos")).toBe("Carlos");
  });
});

describe("0.1.132 A-9 · el favorito británico firma favorite:color", () => {
  it("«favourite colour» canoniza a la misma clave que «favorite color»", () => {
    expect(clave("my favourite colour is red")).toBe("favorite:color");
    expect(clave("my favourite colour is red")).toBe(clave("my favorite color is blue"));
    expect(atributo("my favourite colour is red")?.value).toBe("rojo");
  });
  it("la captura implícita guarda la forma británica", () => {
    expect(extractImplicitFact("my favourite colour is red")).not.toBeNull();
  });
});

describe("0.1.132 A-10 · la dosis de medicación firma med:<sustancia>", () => {
  it("con dosis explícita firma; sin dosis, no firma", () => {
    expect(atributo("tomo metformina 500 mg")).toEqual({ key: "med:metformina", value: "500 mg", singleValued: true });
    expect(atributo("tomo metformina 850 mg")?.key).toBe("med:metformina");
    expect(atributo("tomo metformina 850 mg")?.value).toBe("850 mg");
    expect(clave("tomo metformina")).toBeNull();
    expect(clave("tomo insulina 10 ml")).toBe("med:insulina");
    expect(clave("I take metformin 500 mg")).toBe("med:metformin");
  });
});
