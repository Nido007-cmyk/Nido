/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * numberWords.ts: los números dichos con palabras, en cifras.
 *
 * Medido el 2026-12-29: al mejor de los modelos hechos para traducir, «tómese
 * dos pastillas» se le quedaba en «take the pills», porque «dos» en portugués
 * es «de los». Con la cifra no hay a quién confundir, y NIDO puede comprobar
 * que sigue ahí. «Un», «una» y «uno» no se tocan: casi nunca cuentan.
 */
import type { TalkLang } from "./translate";

type Words = Readonly<Record<string, number>>;
const list = (s: string, from = 0, step = 1): Record<string, number> =>
  Object.fromEntries(s.split(" ").flatMap((w, i) => w.split("|").map((x) => [x, from + i * step])));

/** Sin tildes: así las escribe a veces quien teclea, y nunca quien oye mal. */
const UNITS: Record<TalkLang, Words> = {
  es: { ...list("dos tres cuatro cinco seis siete ocho nueve", 2), uno: 1, un: 1, una: 1 },
  en: { ...list("two three four five six seven eight nine", 2), one: 1 },
  pt: { ...list("dois|duas tres quatro cinco seis sete oito nove", 2), um: 1, uma: 1 },
};
const TEENS: Record<TalkLang, Words> = {
  es: { ...list("diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve", 10), ...list("veintiuno|veintiun|veintiuna veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve", 21) },
  en: list("ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen", 10),
  pt: list("dez onze doze treze quatorze|catorze quinze dezesseis dezessete dezoito dezenove", 10),
};
const TENS: Record<TalkLang, Words> = {
  es: list("veinte treinta cuarenta cincuenta sesenta setenta ochenta noventa", 20, 10),
  en: list("twenty thirty forty fifty sixty seventy eighty ninety", 20, 10),
  pt: list("vinte trinta quarenta cinquenta sessenta setenta oitenta noventa", 20, 10),
};
const HUNDREDS: Record<TalkLang, Words> = {
  es: { ...list("cien|ciento doscientos|doscientas trescientos|trescientas cuatrocientos|cuatrocientas quinientos|quinientas seiscientos|seiscientas setecientos|setecientas ochocientos|ochocientas novecientos|novecientas", 100, 100) },
  en: {},
  pt: list("cem|cento duzentos|duzentas trezentos|trezentas quatrocentos|quatrocentas quinhentos|quinhentas seiscentos|seiscentas setecentos|setecentas oitocentos|oitocentas novecentos|novecentas", 100, 100),
};
const THOUSAND: Record<TalkLang, string> = { es: "mil", en: "thousand", pt: "mil" };
const AND: Record<TalkLang, string> = { es: "y", en: "and", pt: "e" };
/** «Los dos», «the two of them»: es «ambos», no una cantidad. «Las dos» puede ser la hora: eso lo dice lo que va delante. */
const BOTH: Record<TalkLang, RegExp> = {
  es: /(?<!\b(?:a|de|son|para|hasta|desde|sobre|antes de)\s)\b(?:los|las)\s$/i,
  en: /\b(?:the|you|us|these|those)\s$/i,
  pt: /(?<!\p{L})(?:os|as|dos|nos|nas)\s$/iu,
};
/** «Mil gracias», «a hundred times»: no es una cuenta. «Dos veces al día», sí. */
const FIGURE = /^\s(?:gracias|perdones|disculpas|veces|obrigad[oa]s?|vezes|desculpas|thanks|times)(?!\p{L})/iu;

const bare = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

interface Word {
  text: string;
  key: string;
  start: number;
  end: number;
}

const POINT: Record<TalkLang, RegExp> = {
  es: /(\d) (?:punto|coma) (\d+)(?! (?:punto|coma) \d)/gi,
  en: /(\d) point (\d+)(?! point \d)/gi,
  pt: /(\d) (?:ponto|v[ií]rgula) (\d+)(?! (?:ponto|v[ií]rgula) \d)/gi,
};
const ZERO: Record<TalkLang, string> = { es: "cero", en: "zero|oh", pt: "zero" };
const AT: Record<TalkLang, string> = { es: "[Aa] las?", en: "[Aa]t", pt: "[ÀàAa]s" };

const ORDINALS = "first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth".split(" ");
/** «March fourteenth», «June twenty-first»: el día, en cifra, solo detrás de un mes («they may first call» no lo es). */
const DAY = new RegExp(`\\b(january|february|march|april|(?<=\\b(?:on|by|until|before|after|since|and|for) )may|june|july|august|september|october|november|december) (?:(twenty|thirty|20|30)[ -])?(${ORDINALS.join("|")}|thirtieth)\\b`, "gi");
const YEAR = /(?<=\b(?:in|since|until|from|by|year|(?:january|february|march|april|may|june|july|august|september|october|november|december)(?: \d{1,2}(?:st|nd|rd|th)?)?),? )(19|20) ([1-9]\d)(?!\d| ?(?:%|percent|dollars|pills|tablets|people|minutes|days))/gi;
const dayOf = (_: string, month: string, tens: string | undefined, nth: string): string => {
  const n = nth.toLowerCase() === "thirtieth" ? 30 : ORDINALS.indexOf(nth.toLowerCase()) + 1;
  return `${month} ${n + (!tens ? 0 : /^(?:30|thirty)$/i.test(tens) ? 30 : 20)}`;
};

/**
 * Lo que se dice en varias palabras y es una sola cifra: «dos punto cinco», «cero
 * uno cuatro ocho», «a las tres treinta». Hay oídos que lo escriben todo con letras.
 */
function joinFigures(text: string, lang: TalkLang): string {
  let out = text;
  // El cero solo cuenta dentro de una ristra: «cero ganas» se queda como está.
  const zero = new RegExp(`(?<=\\d )(?:${ZERO[lang]})(?!\\p{L})|(?<!\\p{L})(?:${ZERO[lang]})(?= \\d(?:$|[^\\d]))`, "giu");
  for (let before = ""; before !== out; ) {
    before = out;
    out = out.replace(zero, "0");
  }
  // «Nine one one», «nueve uno uno»: se marca entero, no son tres cifras.
  out = out.replace(/(?<!\d[ ,.-]?)([2-9]) 1 1(?! ?\d)/g, "$111");
  if (lang === "es") out = out.replace(/\buno 1 2\b(?! \d)/gi, "112");
  if (lang === "pt") out = out.replace(/\b1 9 (\d)(?! ?\d)/g, "19$1");
  if (lang === "en")
    out = out
      // «Nineteen ninety two» y «January 5 twenty twenty seven» son años, si lo de delante lo pide.
      .replace(YEAR, "$1$2")
      // «Ten thirty in the morning», sin «at» delante.
      .replace(/(?<![\d:.,] ?)\b(1[0-2]|[1-9]) ([0-5]\d)(?= (?:in the (?:morning|afternoon|evening)|at night|[ap]\.? ?m\b))/gi, "$1:$2")
      // «One twenty over eighty»: la presión.
      .replace(/\bone (\d{2})(?= over \d)/gi, "1$1")
      .replace(DAY, dayOf).replace(/\b(1[1-9]) hundred(?:(?: and)? (\d{1,2}))?\b/gi, (_, c: string, r?: string) => String(Number(c) * 100 + Number(r ?? 0)));
  return out
    .replace(/(?<![\d.,:]|(?<!\d)\d )\d(?: \d){3,}(?!\d)/g, (m) => m.replace(/ /g, ""))
    .replace(POINT[lang], lang === "pt" ? "$1,$2" : "$1.$2")
    .replace(new RegExp(`(?<=(?<!\\p{L})${AT[lang]} )(1[0-2]|[1-9]) ([0-5]\\d)(?!\\d| \\p{Lu}|[.,]\\d)`, "gu"), "$1:$2");
}

/** Los números en palabras, en cifras; lo demás, tal cual. */
export function plainNumbers(text: string, lang: TalkLang): string {
  const words: Word[] = [...text.matchAll(/\p{L}+/gu)].map((m) => ({ text: m[0], key: bare(m[0]), start: m.index, end: m.index + m[0].length }));
  /** ¿La palabra i va pegada a la anterior, con un espacio o un guion? */
  const joined = (i: number): boolean => i < words.length && /^(?:\s|-)$/.test(text.slice(words[i - 1]!.end, words[i]!.start));

  /** Un número de 1 a 999 desde i: su valor y la palabra que sigue. */
  const small = (i: number): [number, number] | null => {
    let n = 0;
    let at = i;
    const w = (k: number): string => (k === i || joined(k) ? (words[k]?.key ?? "") : "");
    /** Pasa el «y» solo si detrás sigue el número. */
    const after = (k: number, ...maps: Words[]): number => (w(k) === AND[lang] && maps.some((m) => w(k + 1) in m) ? k + 1 : k);
    if (lang === "en" && w(at) in UNITS.en && w(at + 1) === "hundred") {
      n = UNITS.en[w(at)]! * 100;
      at = after(at + 2, UNITS.en, TEENS.en, TENS.en);
    } else if (lang === "en" && w(at) === "a" && w(at + 1) === "hundred") {
      n = 100;
      at = after(at + 2, UNITS.en, TEENS.en, TENS.en);
    } else if (w(at) in HUNDREDS[lang]) {
      n = HUNDREDS[lang][w(at)]!;
      at = lang === "pt" ? after(at + 1, UNITS.pt, TEENS.pt, TENS.pt) : at + 1;
    }
    if (w(at) in TEENS[lang]) return [n + TEENS[lang][w(at)]!, at + 1];
    if (w(at) in TENS[lang]) {
      n += TENS[lang][w(at)]!;
      const next = lang === "en" ? at + 1 : after(at + 1, UNITS[lang]);
      return (lang === "en" || next > at + 1) && w(next) in UNITS[lang] ? [n + UNITS[lang][w(next)]!, next + 1] : [n, at + 1];
    }
    if (w(at) in UNITS[lang]) return [n + UNITS[lang][w(at)]!, at + 1];
    return at > i && n > 0 ? [n, w(at - 1) === AND[lang] ? at - 1 : at] : null;
  };

  const whole = (i: number): [number, number] | null => {
    // «A thousand two hundred».
    if (lang === "en" && words[i]!.key === "a" && i + 1 < words.length && joined(i + 1) && words[i + 1]!.key === "thousand") {
      const rest = i + 2 < words.length && joined(i + 2) ? small(words[i + 2]!.key === "and" && i + 3 < words.length && joined(i + 3) ? i + 3 : i + 2) : null;
      return rest ? [1000 + rest[0], rest[1]] : [1000, i + 2];
    }
    const first = small(i);
    const k = first ? first[1] : i;
    if ((k === i || joined(k)) && words[k]?.key === THOUSAND[lang]) {
      if (!first && lang === "en") return null;
      const head = (first ? first[0] : 1) * 1000;
      const skip = k + 1 < words.length && joined(k + 1) && words[k + 1]!.key === AND[lang] ? k + 2 : k + 1;
      const rest = skip < words.length && joined(skip) && (skip === k + 1 || lang !== "es") ? small(skip) : null;
      return rest ? [head + rest[0], rest[1]] : [head, k + 1];
    }
    return first;
  };

  const ONE = new Set(["uno", "one", "um"]);
  let out = "";
  let done = 0;
  let lastEnd = -1;
  for (let i = 0; i < words.length; ) {
    const found = whole(i);
    if (!found) {
      i++;
      continue;
    }
    const [value, next] = found;
    const start = words[i]!.start;
    const end = words[next - 1]!.end;
    const alone = next === i + 1;
    const before = text.slice(0, start);
    // «Nueve uno uno»: en una ristra de cifras, el uno también cuenta.
    const inRow = ONE.has(words[i]!.key) && ((lastEnd >= 0 && /^[\s,-]{1,2}$/.test(text.slice(lastEnd, start))) || (alone && joined(next) && words[next]!.key in UNITS[lang] && UNITS[lang][words[next]!.key]! > 1));
    // «15 por ciento» lleva el cien dentro de la palabra, no en la cuenta.
    const percent = value === 100 && alone && /\bpor\s$/i.test(before);
    const both = value === 2 && alone && BOTH[lang].test(before);
    if ((value === 1 && !inRow) || both || percent || ((value === 100 || value === 1000) && FIGURE.test(text.slice(end)))) {
      i = value === 1 ? i + 1 : next;
      continue;
    }
    out += text.slice(done, start) + String(value);
    done = end;
    lastEnd = end;
    i = next;
  }
  return joinFigures(out + text.slice(done), lang);
}
