/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Del texto de una respuesta al texto que se pronuncia: cifras, horas,
 * porcentajes, monedas, unidades, abreviaturas y siglas pasan a
 * palabras en el idioma de la lectura. Kokoro solo recibe fonemas, así
 * que lo que no se escribe aquí con letras no se oiría.
 */

import { cardinal, digitByDigit, englishYear, ordinal, type KokoroLang } from "./numbers";

/**
 * Números que se dicen cifra a cifra siempre: los de emergencia. Una
 * guía de primeros auxilios que dijera «novecientos once» no serviría.
 */
export const DIGIT_BY_DIGIT_NUMBERS: readonly string[] = ["911", "112", "999", "190", "192", "193", "199", "000"];

const WORDS: Record<KokoroLang, Record<string, string>> = {
  es: {
    percent: "por ciento", point: "punto", comma: "coma", minus: "menos", plus: "más", equals: "igual a",
    and: "y", degrees: "grados", at: "arroba", slash: "entre", oclock: "en punto", hours: "",
  },
  en: {
    percent: "percent", point: "point", comma: "point", minus: "minus", plus: "plus", equals: "equals",
    and: "and", degrees: "degrees", at: "at", slash: "over", oclock: "o'clock", hours: "",
  },
  pt: {
    percent: "por cento", point: "ponto", comma: "vírgula", minus: "menos", plus: "mais", equals: "igual a",
    and: "e", degrees: "graus", at: "arroba", slash: "sobre", oclock: "em ponto", hours: "",
  },
};

const UNITS: Record<KokoroLang, Record<string, [string, string]>> = {
  es: {
    km: ["kilómetro", "kilómetros"], kg: ["kilo", "kilos"], mg: ["miligramo", "miligramos"],
    ml: ["mililitro", "mililitros"], cm: ["centímetro", "centímetros"], mm: ["milímetro", "milímetros"],
    "°C": ["grado centígrado", "grados centígrados"], "°F": ["grado Fahrenheit", "grados Fahrenheit"],
    "°": ["grado", "grados"], "€": ["euro", "euros"], "R$": ["real", "reales"], "US$": ["dólar", "dólares"],
    $: ["peso", "pesos"],
  },
  en: {
    km: ["kilometer", "kilometers"], kg: ["kilogram", "kilograms"], mg: ["milligram", "milligrams"],
    ml: ["milliliter", "milliliters"], cm: ["centimeter", "centimeters"], mm: ["millimeter", "millimeters"],
    "°C": ["degree Celsius", "degrees Celsius"], "°F": ["degree Fahrenheit", "degrees Fahrenheit"],
    "°": ["degree", "degrees"], "€": ["euro", "euros"], "R$": ["real", "reais"], "US$": ["dollar", "dollars"],
    $: ["dollar", "dollars"],
  },
  pt: {
    km: ["quilômetro", "quilômetros"], kg: ["quilo", "quilos"], mg: ["miligrama", "miligramas"],
    ml: ["mililitro", "mililitros"], cm: ["centímetro", "centímetros"], mm: ["milímetro", "milímetros"],
    "°C": ["grau Celsius", "graus Celsius"], "°F": ["grau Fahrenheit", "graus Fahrenheit"],
    "°": ["grau", "graus"], "€": ["euro", "euros"], "R$": ["real", "reais"], "US$": ["dólar", "dólares"],
    $: ["dólar", "dólares"],
  },
};

const ABBREVIATIONS: Record<KokoroLang, Array<[RegExp, string]>> = {
  es: [
    [/\bDra\./g, "doctora"], [/\bDr\./g, "doctor"], [/\bSra\./g, "señora"], [/\bSr\./g, "señor"],
    [/\bUd\./g, "usted"], [/\bUds\./g, "ustedes"], [/\betc\./g, "etcétera"], [/\bp\. ?ej\./g, "por ejemplo"],
    [/\baprox\./g, "aproximadamente"], [/\bEE\. ?UU\./g, "Estados Unidos"], [/\bmin\./g, "minutos"],
  ],
  en: [
    [/\bMrs\./g, "missus"], [/\bMr\./g, "mister"], [/\bMs\./g, "miz"], [/\bDr\./g, "doctor"],
    [/\be\.g\./g, "for example"], [/\bi\.e\./g, "that is"], [/\betc\./g, "et cetera"], [/\bvs\./g, "versus"],
    [/\bapprox\./g, "approximately"], [/\bmin\./g, "minutes"],
  ],
  pt: [
    [/\bSra\./g, "senhora"], [/\bSr\./g, "senhor"], [/\bDra\./g, "doutora"], [/\bDr\./g, "doutor"],
    [/\betc\./g, "etcétera"], [/\bp\. ?ex\./g, "por exemplo"], [/\baprox\./g, "aproximadamente"],
    [/\bmin\./g, "minutos"],
  ],
};

const LETTER_NAMES: Record<"es" | "pt", Record<string, string>> = {
  es: {
    A: "a", B: "be", C: "ce", D: "de", E: "e", F: "efe", G: "ge", H: "hache", I: "i", J: "jota", K: "ka",
    L: "ele", M: "eme", N: "ene", Ñ: "eñe", O: "o", P: "pe", Q: "cu", R: "erre", S: "ese", T: "te", U: "u",
    V: "uve", W: "doble uve", X: "equis", Y: "ye", Z: "zeta",
  },
  pt: {
    A: "á", B: "bê", C: "cê", D: "dê", E: "é", F: "éfe", G: "gê", H: "agá", I: "i", J: "jóta", K: "cá",
    L: "éle", M: "ême", N: "ênne", O: "ó", P: "pê", Q: "quê", R: "érre", S: "ésse", T: "tê", U: "u",
    V: "vê", W: "dáblio", X: "xis", Y: "ípsilon", Z: "zê",
  },
};

/** Siglas que se leen como palabra, no letra a letra. */
const READ_AS_WORD = new Set(["NIDO", "ONU", "OTAN", "UNAM", "FIFA", "NASA", "OVNI", "SIDA", "IVA", "PIN", "UNESCO", "UNICEF", "COVID", "LED", "WIFI"]);
/** Siglas con vocales que de todos modos se deletrean. */
const SPELLED = new Set(["OMS", "DNI", "USB", "IA", "UCI", "UE", "EUA", "ADN", "ARN", "IMSS", "SUS", "OEA", "AI", "OK"]);

function spell(word: string, lang: KokoroLang): string {
  if (lang === "en") return [...word].join(" ");
  const names = LETTER_NAMES[lang];
  return [...word].map((c) => names[c] ?? c).join(" ");
}

/** ¿Es una sigla que se dice letra a letra? (mayúsculas, 2–5 letras). */
function isSpelledAcronym(word: string): boolean {
  if (!/^[A-ZÑ]{2,5}$/.test(word)) return false;
  if (READ_AS_WORD.has(word)) return false;
  if (SPELLED.has(word)) return true;
  return !/[AEIOU]/.test(word);
}

/** Lee un número escrito con su separador de miles y decimales. */
function readNumber(raw: string, lang: KokoroLang): string {
  const words = WORDS[lang];
  // Miles con punto o coma y grupos de tres exactos: 1.000 / 1,000 / 12.500.000
  // Clase B (PREP-VOZ 2026-12-19): un grupo inicial «0» nunca es
  // miles — ningún número de miles empieza por 0 — así que «0,500»
  // no entra en esta rama: es el decimal 0,5. Sin la guarda, la
  // forma estándar de escribir las dosis por debajo de la unidad
  // (0,125 / 0,250 / 0,500 mg) se leía ×1000: «quinientos
  // miligramos» por medio miligramo.
  if (/^\d{1,3}([.,]\d{3})+$/.test(raw) && !/^0[.,]/.test(raw)) {
    const sep = raw.match(/[.,]/)![0];
    // «3,500» en inglés y en México son miles; «3.500» en español y portugués también.
    const n = Number(raw.split(sep).join(""));
    if (raw.split(sep).length > 2 || lang === "en" || sep === "." || lang === "es") return cardinal(n, lang);
  }
  const dec = raw.match(/^(\d+)([.,])(\d+)$/);
  if (dec) {
    const [, int, sep, frac] = dec;
    const sepWord = sep === "." ? words.point : words.comma;
    // Fracción de tres dígitos (PREP-VOZ §3.3): se lee como
    // cardinal de la fracción — en es/en por su valor, sin los
    // ceros finales (0,500 = 0,5: «cinco»; 0,250: «veinticinco»),
    // y en pt entera, por milésimas («quinhentos»). Con la regla
    // anterior (más de 2 dígitos → cifra a cifra) la fracción
    // estándar de tres decimales se deletreaba entera.
    let fracWords: string;
    if (frac.length === 3 && lang === "pt") {
      fracWords = cardinal(Number(frac), lang);
    } else if (frac.length === 3) {
      const trimmed = frac.replace(/0+$/, "");
      fracWords =
        trimmed !== "" && !trimmed.startsWith("0") ? cardinal(Number(trimmed), lang) : digitByDigit(frac, lang);
    } else {
      fracWords = frac.length <= 2 && !frac.startsWith("0") ? cardinal(Number(frac), lang) : digitByDigit(frac, lang);
    }
    return `${readInteger(int, lang)} ${sepWord} ${fracWords}`;
  }
  return readInteger(raw.replace(/[.,]/g, ""), lang);
}

function readInteger(digits: string, lang: KokoroLang): string {
  if (DIGIT_BY_DIGIT_NUMBERS.includes(digits)) return digitByDigit(digits, lang);
  // Un cero delante o 7 cifras seguidas o más: un código o un teléfono.
  if ((digits.length > 1 && digits.startsWith("0")) || digits.length >= 7) return digitByDigit(digits, lang);
  return cardinal(Number(digits), lang);
}

function readTime(h: string, m: string, lang: KokoroLang): string {
  const hour = cardinal(Number(h), lang);
  const min = Number(m);
  if (min === 0) return lang === "en" ? `${hour} ${WORDS.en.oclock}` : `${hour} ${WORDS[lang].oclock}`;
  if (lang === "en") return `${hour} ${min < 10 ? `oh ${cardinal(min, "en")}` : cardinal(min, "en")}`;
  return `${hour} ${WORDS[lang].and} ${cardinal(min, lang)}`;
}

const CENTS: Record<KokoroLang, [string, string, string]> = {
  es: ["con", "centavo", "centavos"],
  en: ["and", "cent", "cents"],
  pt: ["e", "centavo", "centavos"],
};

/** «R$ 20,50» → «vinte reais e cinquenta centavos». */
function readMoney(amount: string, cur: string, lang: KokoroLang): string {
  const m = amount.match(/^(\d[\d.,]*?)[.,](\d{2})$/);
  if (m && !/^\d{1,3}([.,]\d{3})+$/.test(amount)) {
    const [, int, cents] = m;
    const [joiner, one, many] = CENTS[lang];
    const intWords = `${readNumber(int, lang)} ${unitWord(cur, int, lang)}`;
    const c = Number(cents);
    return c === 0 ? intWords : `${intWords} ${joiner} ${cardinal(c, lang)} ${c === 1 ? one : many}`;
  }
  return `${readNumber(amount, lang)} ${unitWord(cur, amount, lang)}`;
}

function unitWord(unit: string, amount: string, lang: KokoroLang): string {
  const [one, many] = UNITS[lang][unit];
  return amount.trim() === "1" ? one : many;
}

/** La palabra más larga que se lee (la más larga del inglés corriente tiene 45). */
export const MAX_WORD_LETTERS = 48;
const LONG_WORD = new RegExp(`[\\p{L}\\p{M}'’]{${MAX_WORD_LETTERS + 1},}`, "gu");

/**
 * Pasa a palabras todo lo que no lo es. Devuelve texto con letras,
 * espacios y la puntuación que marca las pausas.
 */
export function normalizeForKokoro(text: string, lang: KokoroLang): string {
  let s = text;
  for (const [re, w] of ABBREVIATIONS[lang]) s = s.replace(re, w);
  const words = WORDS[lang];

  // Monedas antes de la cifra: $100, US$ 5, R$ 20,50, €10.
  s = s.replace(/(US\$|R\$|\$|€)\s?(\d[\d.,]*\d|\d)/g, (_m, cur: string, amount: string) => ` ${readMoney(amount, cur, lang)} `);
  // Unidades tras la cifra: 5 km, 37,5 °C, 20%.
  // «(?<![\d.,])»: la cifra empieza donde empieza el número. Sin eso, una
  // tira larga de cifras se recorre desde cada posición (coste cuadrático:
  // 4.000 cifras pasaban del segundo en Hermes).
  s = s.replace(/(?<![\d.,])(\d[\d.,]*\d|\d)\s?(°C|°F|°|km|kg|mg|ml|cm|mm|€)(?![\p{L}])/gu, (_m, amount: string, unit: string) =>
    ` ${readNumber(amount, lang)} ${unitWord(unit, amount, lang)} `,
  );
  s = s.replace(/(?<![\d.,])(\d[\d.,]*\d|\d)\s?%/g, (_m, amount: string) => ` ${readNumber(amount, lang)} ${words.percent} `);
  // Horas: 10:30, 7:05. En inglés, «3:45 pm» o «7 a.m.»: las letras se
  // deletrean («pee em»), no se leen como la palabra «pm».
  if (lang === "en") {
    s = s.replace(/(\d)\s?([ap])\.?\s?m\.?(?=[\s,;:!?)]|$)/gi, (_m, d: string, ap: string) =>
      `${d} ${ap.toLowerCase() === "a" ? "ay" : "pee"} em`,
    );
  }
  s = s.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_m, h: string, m: string) => readTime(h, m, lang));
  // Teléfonos con guiones o espacios: 555-123-4567 → cifra a cifra.
  s = s.replace(/\b\d{2,4}(?:[- ]\d{2,4}){2,}\b/g, (m) => digitByDigit(m, lang));
  // Ordinales: 1.º 2ª 3er 1st 2nd.
  if (lang === "en") {
    s = s.replace(/\b(\d+)(st|nd|rd|th)\b/gi, (_m, n: string) => ordinal(Number(n), "en"));
  } else {
    s = s.replace(/\b(\d+)\.?(º|°|ª|o|a)(?![\p{L}\d])/gu, (_m, n: string, mark: string) =>
      ordinal(Number(n), lang, mark === "ª" || mark === "a"),
    );
    s = s.replace(/\b(\d+)(er|ra|ro)\b/g, (_m, n: string, suf: string) => ordinal(Number(n), lang, suf === "ra"));
  }
  // Signos entre cifras.
  s = s.replace(/(\d)\s?\+\s?(\d)/g, `$1 ${words.plus} $2`);
  s = s.replace(/(\d)\s?=\s?(\d)/g, `$1 ${words.equals} $2`);
  s = s.replace(/(\d)\s?\/\s?(\d)/g, `$1 ${words.slash} $2`);
  s = s.replace(/(^|[\s(])[-−](\d)/g, `$1${words.minus} $2`);
  s = s.replace(/(\d)\s?-\s?(\d)/g, `$1 ${lang === "en" ? "to" : lang === "es" ? "a" : "a"} $2`);
  // Años en inglés por pares.
  if (lang === "en") {
    s = s.replace(/\b(1[1-9]\d\d|20[1-9]\d)\b(?![.,]\d)/g, (m) => englishYear(Number(m)) ?? m);
  }
  // El resto de cifras.
  s = s.replace(/\d[\d.,]*\d|\d/g, (m) => readNumber(m, lang));
  s = s.replace(/&/g, ` ${words.and} `);
  s = s.replace(/@/g, ` ${words.at} `);
  // Siglas.
  s = s.replace(/\b[A-ZÑ]{2,5}\b/g, (w) => (isSpelledAcronym(w) ? spell(w, lang) : w));
  // Lo que no es letra ni pausa se vuelve espacio.
  s = s.replace(/[–—]/g, ", ");
  s = s.replace(/\.{3}/g, "…");
  s = s.replace(/[^\p{L}\p{M}'’\s.,;:!?¿¡…"()-]/gu, " ");
  // Ninguna palabra de verdad pasa de MAX_WORD_LETTERS letras; una tira
  // así no se puede pronunciar y, en inglés, su coste crece con el
  // cuadrado del largo (4.000 letras: segundos con el teléfono parado).
  s = s.replace(LONG_WORD, " ");
  s = s.replace(/\s+/g, " ").trim();
  // Los cambios de arriba van entre espacios; ninguno queda antes de una pausa.
  s = s.replace(/ ([.,;:!?…)])/g, "$1");
  return s;
}
