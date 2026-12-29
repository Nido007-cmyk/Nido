/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { datesDiffer } from "./calendar";
import type { TalkLang } from "./translate";

const LANGS: TalkLang[] = ["es", "en", "pt"];
const SAME: Record<TalkLang, string>[] = [
  { es: "Vuelva pasado mañana.", en: "Come back the day after tomorrow.", pt: "Volte depois de amanhã." },
  { es: "Mañana por la mañana", en: "Tomorrow morning", pt: "Amanhã de manhã" },
  { es: "Tómela por la mañana y por la noche", en: "Take it in the morning and at night", pt: "Tome de manhã e à noite" },
  { es: "Nos vemos esta noche", en: "See you tonight", pt: "Até hoje à noite" },
  { es: "Me caí ayer", en: "I fell yesterday", pt: "Eu caí ontem" },
  { es: "Me dolió anoche", en: "It hurt last night", pt: "Doeu ontem à noite" },
  { es: "El lunes 3 de mayo", en: "On Monday, May 3", pt: "Na segunda-feira, 3 de maio" },
  { es: "Venga el martes", en: "Come on Tuesday", pt: "Venha na terça" },
  { es: "Puede que llueva", en: "It may rain", pt: "Pode chover" },
  { es: "Es la segunda vez", en: "It is the second time", pt: "É a segunda vez" },
  { es: "Abre todas las mañanas", en: "It opens every morning", pt: "Abre todas as manhãs" },
  { es: "Los domingos no trabajo", en: "I don't work on Sundays", pt: "Não trabalho aos domingos" },
];

describe("los días y los meses", () => {
  it("la misma fecha dicha en otra lengua no da duda", () => {
    for (const s of SAME) for (const a of LANGS) for (const b of LANGS) if (a !== b) expect(datesDiffer(s[a], s[b], a, b), `${s[a]} -> ${s[b]}`).toBe(false);
  });
  it("un día que cambia, falta o sobra, sí", () => {
    expect(datesDiffer("Vuelva pasado mañana.", "Come back next Tuesday.", "es", "en")).toBe(true);
    expect(datesDiffer("Volte depois de amanhã.", "Come back tomorrow.", "pt", "en")).toBe(true);
    expect(datesDiffer("Mi cita es el jueves", "Minha consulta é na terça-feira", "es", "pt")).toBe(true);
    expect(datesDiffer("It expires in March", "Vence en mayo", "en", "es")).toBe(true);
    expect(datesDiffer("Llegó ayer", "He arrived", "es", "en")).toBe(true);
  });
});
