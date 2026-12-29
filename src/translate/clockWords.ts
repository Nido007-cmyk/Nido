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
 * hace NIDO, y solo con horas y minutos dichos enteros. Lo oído llega con los
 * números ya en cifras («a la una menos 10», «at 10 to one»): también valen, si
 * detrás no viene nada que puedan estar contando.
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

const DIGITS = "(?:5|10|15|20|25)";
/** Lo que puede venir detrás de una hora. Con otra cosa, las cifras cuentan algo: «las 2 y 5 pastillas». */
const REST: Record<TalkLang, string> = {
  es: "(?=\\s*(?:$|[.,;?!)]|(?:de la|del|en punto|mañana|hoy|y|o|pero|porque|para|por|cada)(?![\\p{L}])))",
  en: "(?=\\s*(?:$|[.,;?!)]|(?:in|on|am|pm|a\\.m|p\\.m|tomorrow|today|tonight|sharp|and|or|but|because|every)\\b))",
  pt: "(?=\\s*(?:$|[.,;?!)]|(?:da|do|em ponto|amanhã|hoje|e|ou|mas|porque|para|por|cada)(?![\\p{L}])))",
};

const RE = {
  es: new RegExp(`${START}(las?) ${hour("es")} (y|menos) (?:${minute("es")}${END}|(${DIGITS})${END}${REST.es})`, "giu"),
  // En casi toda América: «a diez para la una», «son cuarto para las dos».
  esTo: new RegExp(`${START}(al?|son|es)(?: las?)? (?:un )?(cuarto|cinco|diez|veinte|veinticinco|${DIGITS}) para las? ${hour("es")}${END}${REST.es}`, "giu"),
  // «Five to ten pills» no es una hora: con minutos sueltos hace falta «at» delante y que la frase acabe o siga sin nombre.
  en: new RegExp(
    `${START}(?:((?:a )?quarter|half) (past|after|to|before|till|of)|(?<=\\b(?:at|its|it's|it’s|it is|by|until|till|before|after) )(${one(Object.keys(MINUTES.en))}|${DIGITS}) (past|after|to|before|till)) ${hour("en")}${END}${REST.en}`,
    "giu",
  ),
  ptTo: new RegExp(`${START}${minute("pt")} (?:minutos )?para (as?|às?) ${hour("pt")}${END}`, "giu"),
  // «Às 15 para 7», «às dez para uma»: en cifras, o sin el artículo.
  ptToShort: new RegExp(`${START}(às?|as|são|é) (${one(Object.keys(MINUTES.pt))}|${DIGITS}) (?:minutos )?para (?:(?:as?|às?) )?${hour("pt")}${END}${REST.pt}`, "giu"),
  ptPast: new RegExp(`${START}(às?|as|das|pelas) ${hour("pt")} e (?:${minute("pt")}${END}|(${DIGITS})${END}${REST.pt})`, "giu"),
};

const hourOf = (w: string, l: TalkLang): number => (/^\d/.test(w) ? Number(w) : HOURS[l].indexOf(w.toLowerCase()));
const minsOf = (w: string, l: TalkLang): number => (/^\d/.test(w) ? Number(w) : MINUTES[l][w.toLowerCase()]!);
const at = (h: number, m: number): string => {
  const total = (((h * 60 + m) % 720) + 720) % 720;
  return `${Math.floor(total / 60) || 12}:${String(total % 60).padStart(2, "0")}`;
};

/** La misma frase con las horas en cifras; si no hay ninguna, tal cual. */
export function plainTimes(text: string, lang: TalkLang): string {
  if (lang === "es") {
    const the = (time: string): string => `${/^1:/.test(time) ? "la" : "las"} ${time}`;
    return text
      .replace(RE.es, (_all, _the: string, h: string, sign: string, m: string | undefined, d: string | undefined) => {
        const mins = minsOf((m ?? d)!, "es");
        return the(at(hourOf(h, "es"), sign.toLowerCase() === "y" ? mins : -mins));
      })
      .replace(RE.esTo, (_all, verb: string, m: string, h: string) => `${/^al$/i.test(verb) ? verb.slice(0, 1) : verb} ${the(at(hourOf(h, "es"), -minsOf(m, "es")))}`);
  }
  if (lang === "en") {
    return text.replace(RE.en, (all: string, q: string | undefined, qWord: string, n: string, nWord: string, h: string) => {
      const mins = minsOf(q ?? n, "en");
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
    .replace(RE.ptToShort, (all: string, the: string, m: string, h: string) => (/^meia$/i.test(m) ? all : `${the} ${at(hourOf(h, "pt"), -minsOf(m, "pt"))}`))
    .replace(RE.ptPast, (_all, the: string, h: string, m: string | undefined, d: string | undefined) => `${the} ${at(hourOf(h, "pt"), minsOf((m ?? d)!, "pt"))}`);
}
