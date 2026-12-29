/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * clockWords.ts: las horas dichas, en cifras, antes de traducir.
 *
 * «A las siete menos cuarto» es donde más fallan los modelos: medido el
 * 2026-12-29, los cuatro lo tradujeron mal en algún sentido («seven forty-five»,
 * «quinze para as sete» como 5:15). «6:45» lo escriben bien todos. La cuenta la
 * hace NIDO, y solo con horas y minutos dichos enteros.
 */
import type { TalkLang } from "./translate";

const HOURS: Record<TalkLang, readonly string[]> = {
  es: ["", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce"],
  en: ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"],
  pt: ["", "uma", "duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze"],
};
const MINUTES: Record<TalkLang, Readonly<Record<string, number>>> = {
  es: { cuarto: 15, media: 30, cinco: 5, diez: 10, veinte: 20, veinticinco: 25 },
  en: { "a quarter": 15, quarter: 15, half: 30, five: 5, ten: 10, twenty: 20, "twenty five": 25, "twenty-five": 25 },
  pt: { quinze: 15, meia: 30, cinco: 5, dez: 10, vinte: 20, "vinte e cinco": 25 },
};
const one = (words: readonly string[]): string => [...words].filter(Boolean).sort((a, b) => b.length - a.length).join("|");
const hour = (l: TalkLang): string => `(${one(HOURS[l])}|1[0-2]|[1-9])`;
const minute = (l: TalkLang): string => `(${one(Object.keys(MINUTES[l]))})`;
const END = "(?![\\p{L}\\p{N}:])";
const START = "(?<![\\p{L}\\p{N}:])";

const RE = {
  es: new RegExp(`${START}(las?) ${hour("es")} (y|menos) ${minute("es")}${END}`, "giu"),
  // «Five to ten pills» no es una hora: con minutos sueltos hace falta «at» delante y que la frase acabe o siga sin nombre.
  en: new RegExp(
    `${START}(?:((?:a )?quarter|half) (past|after|to|before|till|of)|(?<=\\b(?:at|its|it's|it’s|it is|by|until|till|before|after) )${minute("en")} (past|after|to|before|till)) ${hour("en")}${END}(?=\\s*(?:$|[.,;?!)]|(?:in|on|am|pm|a\\.m|p\\.m|tomorrow|today|tonight|sharp|and|or|but|because|every)\\b))`,
    "giu",
  ),
  ptTo: new RegExp(`${START}${minute("pt")} (?:minutos )?para (as?|às?) ${hour("pt")}${END}`, "giu"),
  ptPast: new RegExp(`${START}(às?|as|das|pelas) ${hour("pt")} e ${minute("pt")}${END}`, "giu"),
};

const hourOf = (w: string, l: TalkLang): number => (/^\d/.test(w) ? Number(w) : HOURS[l].indexOf(w.toLowerCase()));
const at = (h: number, m: number): string => {
  const total = (((h * 60 + m) % 720) + 720) % 720;
  return `${Math.floor(total / 60) || 12}:${String(total % 60).padStart(2, "0")}`;
};

/** La misma frase con las horas en cifras; si no hay ninguna, tal cual. */
export function plainTimes(text: string, lang: TalkLang): string {
  if (lang === "es") {
    return text.replace(RE.es, (_all, _the: string, h: string, sign: string, m: string) => {
      const mins = MINUTES.es[m.toLowerCase()]!;
      const time = at(hourOf(h, "es"), sign.toLowerCase() === "y" ? mins : -mins);
      return `${/^(?:1|01):/.test(time) ? "la" : "las"} ${time}`;
    });
  }
  if (lang === "en") {
    return text.replace(RE.en, (all: string, q: string | undefined, qWord: string, n: string, nWord: string, h: string) => {
      const mins = MINUTES.en[(q ?? n).toLowerCase()]!;
      const word = q ? qWord : nWord;
      const after = /^(?:past|after)$/i.test(word);
      if (mins === 30 && !after) return all;
      return at(hourOf(h, "en"), after ? mins : -mins);
    });
  }
  return text
    .replace(RE.ptTo, (all: string, m: string, _the: string, h: string) => {
      const mins = MINUTES.pt[m.toLowerCase()]!;
      return mins === 30 ? all : at(hourOf(h, "pt"), -mins);
    })
    .replace(RE.ptPast, (_all, the: string, h: string, m: string) => `${the} ${at(hourOf(h, "pt"), MINUTES.pt[m.toLowerCase()]!)}`);
}
