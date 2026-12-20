/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Números en palabras para la voz Kokoro, en los tres idiomas de NIDO.
 *
 * La voz del sistema lee las cifras sola; Kokoro no: recibe fonemas, y
 * una cifra sin pasar a palabras se perdería entera. Aquí van los
 * cardinales (hasta 999 999 999 999 999; lo que pase de ahí se lee
 * cifra a cifra), los ordinales cortos y la lectura cifra a cifra que
 * usan los teléfonos y los números de emergencia.
 */

export type KokoroLang = "es" | "en" | "pt";

/** El número más grande que se lee como cantidad. */
export const MAX_CARDINAL = 999_999_999_999_999;

const ES_UNITS = [
  "cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez",
  "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve",
  "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis",
  "veintisiete", "veintiocho", "veintinueve",
];
const ES_TENS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const ES_HUNDREDS = [
  "", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos",
  "setecientos", "ochocientos", "novecientos",
];

/** 0–999 en español. `apocope`: «uno» pasa a «un» (antes de «mil», «millones»). */
function es999(n: number, apocope: boolean): string {
  if (n === 100) return "cien";
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(ES_HUNDREDS[h]);
  if (r > 0 || h === 0) {
    let w: string;
    if (r < 30) w = ES_UNITS[r];
    else {
      const t = Math.floor(r / 10);
      const u = r % 10;
      w = u === 0 ? ES_TENS[t] : `${ES_TENS[t]} y ${ES_UNITS[u]}`;
    }
    if (apocope) w = w.replace(/veintiuno$/, "veintiún").replace(/(^| )uno$/, "$1un");
    parts.push(w);
  }
  return parts.join(" ");
}

function esCardinal(n: number): string {
  if (n < 1000) return es999(n, false);
  if (n < 1_000_000) {
    const th = Math.floor(n / 1000);
    const r = n % 1000;
    const head = th === 1 ? "mil" : `${es999(th, true)} mil`;
    return r === 0 ? head : `${head} ${es999(r, false)}`;
  }
  if (n < 1_000_000_000_000) {
    const mill = Math.floor(n / 1_000_000);
    const r = n % 1_000_000;
    const head = mill === 1 ? "un millón" : `${esCardinal(mill).replace(/veintiuno$/, "veintiún").replace(/(^| )uno$/, "$1un")} millones`;
    return r === 0 ? head : `${head} ${esCardinal(r)}`;
  }
  // Billones (PREP-VOZ clase C): 10¹², «un billón». Sin esta escala,
  // el techo viejo dejaba 1.000.000.000.000 en cifra a cifra.
  const bill = Math.floor(n / 1_000_000_000_000);
  const r = n % 1_000_000_000_000;
  const head = bill === 1 ? "un billón" : `${esCardinal(bill).replace(/veintiuno$/, "veintiún").replace(/(^| )uno$/, "$1un")} billones`;
  return r === 0 ? head : `${head} ${esCardinal(r)}`;
}

const PT_UNITS = [
  "zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez",
  "onze", "doze", "treze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove",
];
const PT_TENS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const PT_HUNDREDS = [
  "", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos",
  "setecentos", "oitocentos", "novecentos",
];

function pt999(n: number): string {
  if (n === 100) return "cem";
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(PT_HUNDREDS[h]);
  if (r > 0 || h === 0) {
    if (r < 20) parts.push(PT_UNITS[r]);
    else {
      const t = Math.floor(r / 10);
      const u = r % 10;
      parts.push(u === 0 ? PT_TENS[t] : `${PT_TENS[t]} e ${PT_UNITS[u]}`);
    }
  }
  return parts.join(" e ");
}

/**
 * Portugués: los grupos de tres cifras se dicen de mayor a menor y el
 * último grupo que no es cero lleva «e» delante cuando es menor de cien
 * o centenas justas («mil e vinte», «um milhão e quinhentos mil»,
 * «mil duzentos e trinta»).
 */
function ptCardinal(n: number): string {
  if (n < 1000) return pt999(n);
  const scales: Array<[number, string, string]> = [
    [1_000_000_000_000, "um trilhão", "trilhões"],
    [1_000_000_000, "um bilhão", "bilhões"],
    [1_000_000, "um milhão", "milhões"],
    [1000, "mil", "mil"],
    [1, "", ""],
  ];
  const groups: Array<{ value: number; words: string }> = [];
  let rest = n;
  for (const [unit, one, many] of scales) {
    const g = Math.floor(rest / unit);
    rest %= unit;
    if (g === 0) continue;
    let words: string;
    if (unit === 1) words = pt999(g);
    else if (g === 1) words = one;
    else words = `${pt999(g)} ${many}`;
    groups.push({ value: g, words });
  }
  return groups
    .map((g, i) => {
      if (i === 0) return g.words;
      const last = i === groups.length - 1;
      return last && (g.value < 100 || g.value % 100 === 0) ? `e ${g.words}` : g.words;
    })
    .join(" ");
}

const EN_UNITS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function en99(n: number): string {
  if (n < 20) return EN_UNITS[n];
  const t = Math.floor(n / 10);
  const u = n % 10;
  return u === 0 ? EN_TENS[t] : `${EN_TENS[t]}-${EN_UNITS[u]}`;
}

function en999(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h === 0) return en99(r);
  return r === 0 ? `${EN_UNITS[h]} hundred` : `${EN_UNITS[h]} hundred ${en99(r)}`;
}

function enCardinal(n: number): string {
  if (n < 1000) return en999(n);
  const scales: Array<[number, string]> = [
    [1_000_000_000_000, "trillion"],
    [1_000_000_000, "billion"],
    [1_000_000, "million"],
    [1000, "thousand"],
  ];
  const parts: string[] = [];
  let rest = n;
  for (const [value, name] of scales) {
    if (rest >= value) {
      parts.push(`${en999(Math.floor(rest / value))} ${name}`);
      rest %= value;
    }
  }
  if (rest > 0) parts.push(en999(rest));
  return parts.join(" ");
}

/** Un entero en palabras; fuera de rango (o no entero), cifra a cifra. */
export function cardinal(n: number, lang: KokoroLang): string {
  if (!Number.isInteger(n) || n < 0 || n > MAX_CARDINAL) return digitByDigit(String(n).replace(/\D/g, ""), lang);
  if (lang === "es") return esCardinal(n);
  if (lang === "pt") return ptCardinal(n);
  return enCardinal(n);
}

/** Los años en inglés se leen por pares: 1990 «nineteen ninety», 2024 «twenty twenty-four». */
export function englishYear(n: number): string | null {
  if (!Number.isInteger(n)) return null;
  if (n >= 1100 && n <= 1999) {
    const hi = Math.floor(n / 100);
    const lo = n % 100;
    if (lo === 0) return `${en99(hi)} hundred`;
    return `${en99(hi)} ${lo < 10 ? `oh ${EN_UNITS[lo]}` : en99(lo)}`;
  }
  if (n >= 2010 && n <= 2099) return `twenty ${en99(n % 100)}`;
  return null;
}

const DIGIT_WORDS: Record<KokoroLang, string[]> = {
  es: ES_UNITS.slice(0, 10),
  pt: PT_UNITS.slice(0, 10),
  en: EN_UNITS.slice(0, 10),
};

/** «911» → «nueve uno uno». Lo que no es cifra se ignora. */
export function digitByDigit(digits: string, lang: KokoroLang): string {
  return [...digits].filter((c) => c >= "0" && c <= "9").map((c) => DIGIT_WORDS[lang][Number(c)]).join(" ");
}

const ES_ORD = ["", "primero", "segundo", "tercero", "cuarto", "quinto", "sexto", "séptimo", "octavo", "noveno", "décimo"];
const PT_ORD = ["", "primeiro", "segundo", "terceiro", "quarto", "quinto", "sexto", "sétimo", "oitavo", "nono", "décimo"];

/**
 * Ordinal. `feminine` para «1.ª» / «1ª». Del 11 en adelante el español
 * y el portugués dicen el cardinal (como en la calle: «el piso quince»).
 */
export function ordinal(n: number, lang: KokoroLang, feminine = false): string {
  if (lang === "en") return englishOrdinal(n);
  const table = lang === "es" ? ES_ORD : PT_ORD;
  if (n >= 1 && n <= 10) {
    const w = table[n];
    return feminine ? w.replace(/o$/, "a") : w;
  }
  return cardinal(n, lang);
}

function englishOrdinal(n: number): string {
  const words = cardinal(n, "en");
  const irregular: Record<string, string> = {
    one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth",
  };
  return words.replace(/([a-z]+)$/, (last) => {
    if (irregular[last]) return irregular[last];
    if (last.endsWith("y")) return `${last.slice(0, -1)}ieth`;
    return `${last}th`;
  });
}
