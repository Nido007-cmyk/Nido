/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * text.ts (respuestas al momento): el texto como lo leen las reglas, los
 * números escritos con palabras y los números como los lee una persona.
 * Puro: no toca el teléfono.
 */
import { COMMA_REGIONS } from "../../utils/phoneFormat";

export type Lang = "es" | "en" | "pt";
export const LANGS: readonly Lang[] = ["es", "en", "pt"];

/** Lo que las respuestas necesitan saber del teléfono. Todo es opcional menos la hora. */
export interface InstantCtx {
  now: Date;
  /** Idioma de la app: manda cuando la frase vale en dos idiomas. */
  uiLang: Lang;
  /** Región del teléfono (ISO, dos letras). Cambia las fiestas y las unidades. */
  region?: string | null;
  /** Huso horario del teléfono (IANA), si se sabe. */
  zone?: string | null;
  /** Minutos que un huso le lleva a UTC en ese instante, o null si no se sabe. */
  offset?: (zone: string, at: number) => number | null;
  /** Azar en [0, 1). En la app sale del generador seguro del teléfono. */
  random?: () => number;
}

export interface InstantHit {
  /** De qué familia sale: para las pruebas y para el título de la conversación. */
  kind: string;
  lang: Lang;
  text: string;
}

/** Elige el texto del idioma. */
export function tr(lang: Lang, es: string, en: string, pt: string): string {
  return lang === "en" ? en : lang === "pt" ? pt : es;
}

const LEAD: Record<Lang, RegExp> = {
  es: /^(?:oye|oiga|hola|buenas|nido|por favor|porfa|porfavor|a ver|bueno|y|pues|disculpa|perdona|una pregunta|(?:me )?(?:puedes|podrias|puede|podria) (?:decir(?:me)?|explicar(?:me)?|ayudar(?:me)? a saber)|(?:me )?(?:dices|dirias)|dime|sabes|sabrias(?: decirme)?|(?:quiero|quisiera|necesito|me gustaria|queria) saber|tengo que saber)\b[\s,:.]*/,
  en: /^(?:hey|hi|hello|ok|okay|nido|please|so|and|well|excuse me|quick question|(?:can|could|would|will) you (?:please )?(?:tell me|let me know|help me (?:know|figure out|find out))|tell me|let me know|do you know|(?:i (?:want|need|would like|wanna)|id like) to know)\b[\s,:.]*/,
  pt: /^(?:oi|ola|ei|nido|por favor|bom|e|entao|com licenca|uma pergunta|(?:voce )?(?:pode|poderia) (?:me )?(?:dizer|falar|explicar)|me (?:diga|diz|fala|fale)|diga|(?:voce |vc )?sabe|(?:quero|queria|preciso|gostaria de) saber)\b[\s,:.]*/,
};

/** Minúsculas, sin acentos ni comillas ni signos de pregunta, con un solo espacio. */
export function plain(raw: string): string {
  return (raw ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[¿¡?!"“”«»`´]/g, " ")
    .replace(/[’']/g, "")
    .replace(/[\u00a0\s]+/g, " ")
    .replace(/(?<![\s.,;:])[\s.,;:]+$/, "")
    .trim();
}

/** Quita las muletillas de arranque («oye, me puedes decir…») y la cortesía del final. */
export function strip(p: string, lang: Lang): string {
  let t = p;
  for (let i = 0; i < 4; i++) {
    const n = t.replace(LEAD[lang], "").trim();
    if (!n || n === t) break;
    t = n;
  }
  const tail = { es: /[\s,]+(?:por favor|porfa|porfavor|nido)$|(?<! de)[\s,]+(?:(?:muchas|mil) )?gracias$/, en: /[\s,]+(?:please|thanks|thank you|nido)$/, pt: /[\s,]+(?:por favor|obrigad[oa]|nido)$/ }[lang];
  for (let i = 0; i < 2; i++) {
    const n = t.replace(tail, "").trim();
    if (!n || n === t) break;
    t = n;
  }
  return t;
}

// ───────────────────────── números con palabras ─────────────────────────

const UNITS: Record<Lang, Record<string, number>> = {
  es: {
    cero: 0, uno: 1, un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
    once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
    veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
    veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60,
    setenta: 70, ochenta: 80, noventa: 90,
  },
  en: {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
    forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  },
  pt: {
    zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, meia: 6, sete: 7, oito: 8, nove: 9, dez: 10,
    onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
    vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90,
  },
};
const HUNDREDS: Record<Lang, Record<string, number>> = {
  es: { cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900 },
  en: {},
  pt: { cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900 },
};
const AND: Record<Lang, string> = { es: "y", en: "and", pt: "e" };
const THOUSAND = new Set(["mil", "thousand"]);
const MILLION = new Set(["millon", "millones", "million", "millions", "milhao", "milhoes"]);
/** Solas son artículo o pronombre («una taza», «which one»): no se vuelven cifra. */
const ARTICLE = new Set(["un", "una", "uno", "one", "um", "uma", "meia"]);

/** «mil doscientos entre tres» → «1200 entre 3». Lo que no es un número se queda igual. */
export function wordsToDigits(p: string, lang: Lang): string {
  const U = UNITS[lang];
  const H = HUNDREDS[lang];
  const words = p.split(" ");
  const out: string[] = [];
  let i = 0;
  const isNum = (w: string | undefined) => w !== undefined && (w in U || w in H || THOUSAND.has(w) || MILLION.has(w) || (lang === "en" && w === "hundred"));
  while (i < words.length) {
    const tail = /[,.;:]$/.exec(words[i])?.[0] ?? "";
    const w0 = tail ? words[i].slice(0, -1) : words[i];
    // «50 por ciento»: aquí «ciento» es el signo, no cien.
    if (!isNum(w0) || (/^cent?o$|^ciento$/.test(w0) && words[i - 1] === "por")) {
      out.push(words[i++]);
      continue;
    }
    let total = 0;
    let cur = 0;
    let last = Infinity; // el siguiente trozo tiene que ser menor
    let j = i;
    let used = 0;
    let end = "";
    while (j < words.length && !end) {
      let w = words[j];
      const m = /^(.*?)([,.;:])$/.exec(w);
      if (m) w = m[1];
      if (w === AND[lang] && used > 0 && !m) {
        const next = (words[j + 1] ?? "").replace(/[,.;:]$/, "");
        const v = U[next];
        const ok = v !== undefined && (lang === "es" ? last >= 30 && last < 100 && v < 10 : v < last);
        const h = lang === "pt" ? H[next] : undefined;
        if (!ok && !(h !== undefined && h < last)) break;
        j++;
        continue;
      }
      if (THOUSAND.has(w)) {
        if (used > 0 && cur === 0) break;
        total += Math.max(1, cur) * 1000;
        cur = 0;
        last = 1000;
      } else if (MILLION.has(w)) {
        if (cur === 0) break;
        total += cur * 1e6;
        cur = 0;
        last = 1e6;
      } else if (lang === "en" && w === "hundred") {
        if (cur < 1 || cur > 99) break;
        cur *= 100;
        last = 100;
      } else if (w in H) {
        if (cur !== 0 || H[w] >= last) break;
        cur += H[w];
        last = 100;
      } else if (w in U) {
        const v = U[w];
        // «treinta cuatro» no es un número español; «twenty one» sí es inglés.
        if (cur % 100 !== 0) {
          const joined = lang === "es" ? words[j - 1] === "y" : lang === "pt" ? words[j - 1] === "e" : true;
          if (!(joined && last >= 20 && last < 100 && v < 10)) break;
        }
        cur += v;
        last = v >= 20 && v % 10 === 0 ? v : 1;
      } else break;
      used++;
      j++;
      if (m) end = m[2];
    }
    // Un «una» suelto es un artículo.
    if (used === 0 || (used === 1 && ARTICLE.has(w0))) {
      out.push(words[i++]);
      continue;
    }
    // No se queda colgado un «y» que no unía nada.
    while (!end && words[j - 1] === AND[lang]) j--;
    out.push(String(total + cur) + end);
    i = j;
  }
  return out.join(" ");
}

/** Los números en inglés llevan guion: «twenty-one». */
export function unhyphenNumbers(p: string): string {
  return p.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)-(one|two|three|four|five|six|seven|eight|nine)\b/g, "$1 $2");
}

// ───────────────────────── números con cifras ─────────────────────────

/** Un número tal como se escribe: «1,200.50», «1.200,50», «48,5», «1 200». */
export const NUM = "\\d+(?:[.,]\\d+)*";

/**
 * El valor de un número escrito. Con un solo separador seguido de tres
 * cifras («1.200») se lee como miles: solo lo usan cuentas de dinero, de
 * personas y de cosas, donde nadie escribe tres decimales.
 */
export function readNumber(s: string): number | null {
  const t = s.trim();
  if (!/^\d+(?:[.,]\d+)*$/.test(t)) return null;
  const seps = t.replace(/\d/g, "");
  if (!seps) return Number(t);
  const lastSep = Math.max(t.lastIndexOf("."), t.lastIndexOf(","));
  const mixed = seps.includes(".") && seps.includes(",");
  const same = !mixed && seps.length > 1;
  const tail = t.length - lastSep - 1;
  if (mixed) return Number(t.slice(0, lastSep).replace(/[.,]/g, "") + "." + t.slice(lastSep + 1));
  if (same) return /^\d{1,3}(?:[.,]\d{3})+$/.test(t) ? Number(t.replace(/[.,]/g, "")) : null;
  if (tail === 3 && lastSep >= 1 && lastSep <= 3 && t[0] !== "0") return Number(t.replace(/[.,]/g, ""));
  return Number(t.replace(",", "."));
}

/** ¿La persona escribió los decimales con coma? La respuesta los escribe igual. */
export function usesComma(raw: string): boolean {
  return /\d,\d{1,2}(?!\d)/.test(raw) && !/\d\.\d{1,2}(?!\d)/.test(raw);
}

/** Países donde el decimal se escribe con coma. */

/**
 * ¿Coma o punto decimal en la respuesta? Primero, como lo escribió la
 * persona; si no escribió decimales, como se escriben en su país.
 */
export function commaStyle(raw: string, l: Lang, region?: string | null): boolean {
  if (usesComma(raw)) return true;
  if (/\d\.\d{1,2}(?!\d)/.test(raw)) return false;
  if (region) return COMMA_REGIONS.has(region) && l !== "en";
  return l === "pt";
}

/** Un número para leer: como mucho `max` decimales, sin ceros de sobra, y con los miles separados. */
export function show(x: number, comma = false, max = 2): string {
  if (!Number.isFinite(x)) return String(x);
  const abs = Math.abs(x);
  const dec = abs !== 0 && abs < 0.01 ? Math.min(8, 2 - Math.floor(Math.log10(abs))) : max;
  let s = (Math.round((abs + Number.EPSILON) * 10 ** dec) / 10 ** dec).toFixed(dec);
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  const [int, frac] = s.split(".");
  // Desde diez mil, con separación: «12,500» o «12.500» según el decimal.
  const grouped = int.length > 4 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, comma ? "." : ",") : int;
  return (x < 0 && Number(s) !== 0 ? "-" : "") + grouped + (frac ? (comma ? "," : ".") + frac : "");
}

/** Dinero: siempre con dos decimales si los tiene. */
export function money(x: number, comma = false): string {
  const r = Math.round((x + Number.EPSILON) * 100) / 100;
  if (Number.isInteger(r)) return show(r, comma);
  const s = show(r, comma);
  return /[.,]\d$/.test(s) ? s + "0" : s;
}
