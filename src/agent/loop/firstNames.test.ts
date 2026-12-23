/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que le pasa a alguien no es su nombre.
 *
 * «my son is choking» contestaba «Done, I'll remember Choking (son)» en vez de
 * abrir la guía de atragantamiento (tablet emulada, 2026-12-23). Venía de la
 * 0.1.20: tras «my son is» se tomaba por nombre cualquier palabra.
 */
import { describe, expect, it } from "vitest";
import { classifyIntent } from "./intent";
import { extractImplicitFact, extractPeople, extractRememberFact } from "./rememberRouter";

const EN = {
  who: ["son", "daughter", "baby", "dad", "mom", "wife", "husband", "friend", "grandma", "brother", "partner", "dog"],
  what: ["choking", "bleeding", "bleeding a lot", "unconscious", "not breathing", "drowning", "having a seizure", "having a heart attack", "having a stroke", "burned", "poisoned", "turning blue", "stung by a bee", "bitten by a snake", "vomiting blood", "in shock", "dying", "dizzy", "very hot", "trapped", "suffocating", "hurt", "on the floor and doesn't answer", "electrocuted", "fainting", "having trouble breathing", "allergic to peanuts", "sick", "pregnant", "in the hospital"],
};
const ES = {
  who: ["mi hijo", "mi bebé", "mi mamá", "mi esposa", "mi amigo", "mi perro"],
  what: ["se atraganta", "se está ahogando", "está sangrando", "no respira", "está inconsciente", "tiene un infarto", "se quemó", "está convulsionando", "se desmayó", "está morado", "se tomó cloro", "está envenenado", "es alérgico al cacahuate", "está enfermo"],
};
const PT = {
  who: ["meu filho", "meu bebê", "minha mãe", "minha esposa", "meu amigo", "meu cachorro"],
  what: ["está engasgado", "está sangrando", "não respira", "está inconsciente", "está tendo um infarto", "se queimou", "está convulsionando", "desmaiou", "está roxo", "bebeu água sanitária", "está envenenado", "é alérgico a amendoim", "está doente"],
};
const written = (q: string) => [q, `${q.charAt(0).toUpperCase()}${q.slice(1)}!`, q.toUpperCase()];
const phrases = [
  ...EN.who.flatMap((w) => EN.what.map((s) => `my ${w} is ${s}`)),
  ...ES.who.flatMap((w) => ES.what.map((s) => `${w} ${s}`)),
  ...PT.who.flatMap((w) => PT.what.map((s) => `${w} ${s}`)),
];

describe("lo que le pasa a alguien no es su nombre", () => {
  it("ninguna de esas frases crea a una persona, se escriba como se escriba", () => {
    expect(phrases.length).toBeGreaterThan(500);
    expect(phrases.flatMap(written).filter((q) => extractPeople(q).length > 0)).toEqual([]);
  });

  it("y no acaban en la memoria, sino en su guía: solo se guarda sin pedirlo lo que a un perro le dura", () => {
    expect(phrases.filter((q) => classifyIntent(q, { peek: true }) === "recordar")).toEqual([
      "my dog is allergic to peanuts",
      "mi perro es alérgico al cacahuate",
      "meu cachorro é alérgico a amendoim",
    ]);
  });

  it.each(["my car is on fire", "my car is broken", "my bank is closed", "my phone is ringing", "my city is flooded", "my cat is stuck in a tree"])("«%s» pasa ahora: no se guarda", (q) => {
    expect(extractImplicitFact(q)).toBeNull();
  });

  it.each(["my dog is Bruno", "my dog is a golden retriever", "my car is red", "my car is a Toyota", "my bank is chase", "my city is Tucson", "my dog is 3 years old", "my job is plumber"])("«%s» sí", (q) => {
    expect(extractImplicitFact(q)?.content).toBe(q);
  });

  it.each([
    ["my sister is Ana", [["Ana", "sister"]]],
    ["my sister is ana", [["Ana", "sister"]]],
    ["my son is Jaylen", [["Jaylen", "son"]]],
    ["My Sister Is Anna", [["Anna", "sister"]]],
    ["my wife is Rose", [["Rose", "wife"]]],
    ["my brother is called john", [["John", "brother"]]],
    ["my mom's name is mary", [["Mary", "mom"]]],
    ["my dad is Peter and my mom is Sue", [["Peter", "dad"], ["Sue", "mom"]]],
    ["my best friend is Luis", [["Luis", "best friend"]]],
    ["Ana is my sister", [["Ana", "sister"]]],
    ["recuerda mi hermana Laura", [["Laura", "hermana"]]],
    ["recuerda que mi hermana laura cumple el 3 de mayo", [["Laura", "hermana"]]],
    ["recuerda que mi hermano yadiel cumple el 3 de mayo", [["Yadiel", "hermano"]]],
    ["lembra que meu irmão João faz aniversário em maio", [["João", "irmão"]]],
    ["remember my cousin yadiel lives in Tucson", [["Yadiel", "cousin"]]],
  ])("«%s» sí dice un nombre", (q, people) => {
    expect(extractPeople(q).map((p) => [p.name, p.relationship])).toEqual(people);
  });

  it.each(["my wife is Mexican", "my best friend is Sick", "my daughter is Leo's friend", "my boss is a jerk", "my grandpa is 90", "Sick is my friend"])("«%s» no", (q) => {
    expect(extractPeople(q)).toEqual([]);
  });

  it.each([
    ["remember that my son is allergic to nuts", "my son is allergic to nuts"],
    ["remember my brother lives in Miami", "my brother lives in Miami"],
    ["recuerda que mi hijo es alérgico al cacahuate", "mi hijo es alérgico al cacahuate"],
    ["recuerda que mi papá tiene diabetes", "mi papá tiene diabetes"],
    ["lembre que minha avó toma remédio", "minha avó toma remédio"],
  ])("«%s» se guarda como dato, no como una persona llamada así", (q, fact) => {
    expect(extractPeople(q)).toEqual([]);
    expect(extractRememberFact(q)?.content).toBe(fact);
  });
});
