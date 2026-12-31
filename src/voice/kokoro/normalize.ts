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
 *
 * Auditoría del 23 dic (VN-1 a VN-8, VN-15): la batería de 333 casos
 * de normalize.cifras.test.ts fija la lectura de cada forma corriente
 * de escribir una cifra en los tres idiomas. Al tocar una pasada, esa
 * batería dice qué otra lectura cambió.
 */

import { cardinal, digitByDigit, englishYear, MAX_CARDINAL, ordinal, type KokoroLang } from "./numbers";

/**
 * Números que se dicen cifra a cifra siempre: los de emergencia y las
 * líneas de crisis. Una guía de primeros auxilios que dijera
 * «novecientos once» no serviría, y «novecientos ochenta y ocho» no es
 * como se marca la línea 988 de Estados Unidos (VN-5), ni «cento e
 * oitenta e oito» el CVV de Brasil. Ante una unidad («112 mg», «190
 * lpm») son cantidades y se leen como tales.
 */
export const DIGIT_BY_DIGIT_NUMBERS: readonly string[] = ["911", "112", "999", "190", "192", "193", "199", "000", "988", "188"];

/** Separador de miles con espacio («10 000»), marcado por dentro con un carácter privado (VN-15). */
const SP = "\uE000";
/** Una cifra con sus separadores. */
const NUM = `(?:\\d[\\d.,${SP}]*\\d|\\d)`;

type Gender = "m" | "f";

const WORDS: Record<KokoroLang, Record<string, string>> = {
  es: {
    percent: "por ciento", point: "punto", comma: "coma", minus: "menos", plus: "más", equals: "igual a",
    and: "y", degrees: "grados", at: "arroba", slash: "entre", oclock: "en punto", hours: "",
    to: "a", ratio: "a", times: "por", number: "número", dash: "guion", km: "kilómetro", ext: "extensión",
    sci: "por diez elevado a", ofFraction: "de",
  },
  en: {
    percent: "percent", point: "point", comma: "point", minus: "minus", plus: "plus", equals: "equals",
    and: "and", degrees: "degrees", at: "at", slash: "over", oclock: "o'clock", hours: "",
    to: "to", ratio: "to", times: "times", number: "number", dash: "dash", km: "kilometer", ext: "extension",
    sci: "times ten to the power of", ofFraction: "",
  },
  pt: {
    percent: "por cento", point: "ponto", comma: "vírgula", minus: "menos", plus: "mais", equals: "igual a",
    and: "e", degrees: "graus", at: "arroba", slash: "sobre", oclock: "em ponto", hours: "",
    to: "a", ratio: "para", times: "por", number: "número", dash: "traço", km: "quilômetro", ext: "ramal",
    sci: "vezes dez elevado a", ofFraction: "de",
  },
};

/**
 * VN-3: signos que cambian el sentido de una cifra. Sin esta tabla
 * desaparecían: «No dar a niños < 2 años» se oía «No dar a niños dos
 * años», lo contrario de lo escrito.
 */
const SIGNS: Record<KokoroLang, Record<string, string>> = {
  es: { "<": "menos de", ">": "más de", "≤": "como máximo", "≥": "al menos", "~": "aproximadamente", "≈": "aproximadamente", "±": "más o menos" },
  en: { "<": "less than", ">": "more than", "≤": "at most", "≥": "at least", "~": "about", "≈": "about", "±": "plus or minus" },
  pt: { "<": "menos de", ">": "mais de", "≤": "no máximo", "≥": "pelo menos", "~": "aproximadamente", "≈": "aproximadamente", "±": "mais ou menos" },
};

/** [singular, plural, género]. El género (VN-8) decide «una hora», «doscientas gotas», «duas horas». */
type UnitEntry = [string, string, Gender?];

const UNITS: Record<KokoroLang, Record<string, UnitEntry>> = {
  es: {
    km: ["kilómetro", "kilómetros"], kg: ["kilo", "kilos"], mg: ["miligramo", "miligramos"],
    ml: ["mililitro", "mililitros"], cm: ["centímetro", "centímetros"], mm: ["milímetro", "milímetros"],
    "°C": ["grado centígrado", "grados centígrados"], "°F": ["grado Fahrenheit", "grados Fahrenheit"],
    "°": ["grado", "grados"], "€": ["euro", "euros"], "R$": ["real", "reales"], "US$": ["dólar", "dólares"],
    $: ["peso", "pesos"],
    // Clase H (PREP-VOZ): unidades que la tabla no tenía y llegaban
    // como letras sueltas al motor («uno g», «diez UI», «sesenta lpm»).
    g: ["gramo", "gramos"], L: ["litro", "litros"], m: ["metro", "metros"], h: ["hora", "horas", "f"],
    UI: ["unidad internacional", "unidades internacionales", "f"], IU: ["unidad internacional", "unidades internacionales", "f"],
    mcg: ["microgramo", "microgramos"], mmHg: ["milímetro de mercurio", "milímetros de mercurio"],
    lpm: ["latido por minuto", "latidos por minuto"], ppm: ["parte por millón", "partes por millón", "f"],
    min: ["minuto", "minutos"],
    // VN-6: las que faltaban y se leían letra a letra o pegadas.
    dL: ["decilitro", "decilitros"], mmol: ["milimol", "milimoles"], "µg": ["microgramo", "microgramos"],
    oz: ["onza", "onzas", "f"], lb: ["libra", "libras", "f"], ft: ["pie", "pies"], mi: ["milla", "millas", "f"],
    mph: ["milla por hora", "millas por hora", "f"], tsp: ["cucharadita", "cucharaditas", "f"], tbsp: ["cucharada", "cucharadas", "f"],
    U: ["unidad", "unidades", "f"], V: ["voltio", "voltios"], A: ["amperio", "amperios"], W: ["vatio", "vatios"],
    kW: ["kilovatio", "kilovatios"], kWh: ["kilovatio hora", "kilovatios hora"], Hz: ["hercio", "hercios"],
    dB: ["decibelio", "decibelios"], KB: ["kilobyte", "kilobytes"], MB: ["megabyte", "megabytes"],
    GB: ["gigabyte", "gigabytes"], TB: ["terabyte", "terabytes"], kcal: ["kilocaloría", "kilocalorías", "f"],
    "cm³": ["centímetro cúbico", "centímetros cúbicos"], "m³": ["metro cúbico", "metros cúbicos"],
    "cm²": ["centímetro cuadrado", "centímetros cuadrados"], "m²": ["metro cuadrado", "metros cuadrados"],
    "km²": ["kilómetro cuadrado", "kilómetros cuadrados"], s: ["segundo", "segundos"], seg: ["segundo", "segundos"],
  },
  en: {
    km: ["kilometer", "kilometers"], kg: ["kilogram", "kilograms"], mg: ["milligram", "milligrams"],
    ml: ["milliliter", "milliliters"], cm: ["centimeter", "centimeters"], mm: ["millimeter", "millimeters"],
    "°C": ["degree Celsius", "degrees Celsius"], "°F": ["degree Fahrenheit", "degrees Fahrenheit"],
    "°": ["degree", "degrees"], "€": ["euro", "euros"], "R$": ["real", "reais"], "US$": ["dollar", "dollars"],
    $: ["dollar", "dollars"],
    // Class H (PREP-VOZ): units the table lacked, reaching the engine as bare letters.
    g: ["gram", "grams"], L: ["liter", "liters"], m: ["meter", "meters"], h: ["hour", "hours"],
    UI: ["international unit", "international units"], IU: ["international unit", "international units"],
    mcg: ["microgram", "micrograms"], mmHg: ["millimeter of mercury", "millimeters of mercury"],
    lpm: ["beat per minute", "beats per minute"], ppm: ["part per million", "parts per million"],
    min: ["minute", "minutes"],
    // VN-6.
    dL: ["deciliter", "deciliters"], mmol: ["millimole", "millimoles"], "µg": ["microgram", "micrograms"],
    oz: ["ounce", "ounces"], lb: ["pound", "pounds"], ft: ["foot", "feet"], mi: ["mile", "miles"],
    mph: ["mile per hour", "miles per hour"], tsp: ["teaspoon", "teaspoons"], tbsp: ["tablespoon", "tablespoons"],
    U: ["unit", "units"], V: ["volt", "volts"], A: ["ampere", "amperes"], W: ["watt", "watts"],
    kW: ["kilowatt", "kilowatts"], kWh: ["kilowatt hour", "kilowatt hours"], Hz: ["hertz", "hertz"],
    dB: ["decibel", "decibels"], KB: ["kilobyte", "kilobytes"], MB: ["megabyte", "megabytes"],
    GB: ["gigabyte", "gigabytes"], TB: ["terabyte", "terabytes"], kcal: ["kilocalorie", "kilocalories"],
    "cm³": ["cubic centimeter", "cubic centimeters"], "m³": ["cubic meter", "cubic meters"],
    "cm²": ["square centimeter", "square centimeters"], "m²": ["square meter", "square meters"],
    "km²": ["square kilometer", "square kilometers"], s: ["second", "seconds"], seg: ["second", "seconds"],
  },
  pt: {
    km: ["quilômetro", "quilômetros"], kg: ["quilo", "quilos"], mg: ["miligrama", "miligramas"],
    ml: ["mililitro", "mililitros"], cm: ["centímetro", "centímetros"], mm: ["milímetro", "milímetros"],
    "°C": ["grau Celsius", "graus Celsius"], "°F": ["grau Fahrenheit", "graus Fahrenheit"],
    "°": ["grau", "graus"], "€": ["euro", "euros"], "R$": ["real", "reais"], "US$": ["dólar", "dólares"],
    $: ["dólar", "dólares"],
    // Classe H (PREP-VOZ): unidades que a tabela não tinha e chegavam como letras soltas.
    g: ["grama", "gramas"], L: ["litro", "litros"], m: ["metro", "metros"], h: ["hora", "horas", "f"],
    UI: ["unidade internacional", "unidades internacionais", "f"], IU: ["unidade internacional", "unidades internacionais", "f"],
    mcg: ["micrograma", "microgramas"], mmHg: ["milímetro de mercúrio", "milímetros de mercúrio"],
    lpm: ["batimento por minuto", "batimentos por minuto"], ppm: ["parte por milhão", "partes por milhão", "f"],
    min: ["minuto", "minutos"],
    // VN-6.
    dL: ["decilitro", "decilitros"], mmol: ["milimol", "milimoles"], "µg": ["micrograma", "microgramas"],
    oz: ["onça", "onças", "f"], lb: ["libra", "libras", "f"], ft: ["pé", "pés"], mi: ["milha", "milhas", "f"],
    mph: ["milha por hora", "milhas por hora", "f"], tsp: ["colher de chá", "colheres de chá", "f"], tbsp: ["colher de sopa", "colheres de sopa", "f"],
    U: ["unidade", "unidades", "f"], V: ["volt", "volts"], A: ["ampere", "amperes"], W: ["watt", "watts"],
    kW: ["quilowatt", "quilowatts"], kWh: ["quilowatt hora", "quilowatts hora"], Hz: ["hertz", "hertz"],
    dB: ["decibel", "decibéis"], KB: ["kilobyte", "kilobytes"], MB: ["megabyte", "megabytes"],
    GB: ["gigabyte", "gigabytes"], TB: ["terabyte", "terabytes"], kcal: ["quilocaloria", "quilocalorias", "f"],
    "cm³": ["centímetro cúbico", "centímetros cúbicos"], "m³": ["metro cúbico", "metros cúbicos"],
    "cm²": ["centímetro quadrado", "centímetros quadrados"], "m²": ["metro quadrado", "metros quadrados"],
    "km²": ["quilômetro quadrado", "quilômetros quadrados"], s: ["segundo", "segundos"], seg: ["segundo", "segundos"],
  },
};

/** Otras formas de escribir la misma unidad (VN-6: «mL», «dl», «l», «μg» griega, «ºC» con la o volada). */
const UNIT_ALIASES: Record<string, string> = {
  mL: "ml", ML: "ml", Ml: "ml", dl: "dL", l: "L", lbs: "lb", "μg": "µg", "ºC": "°C", "ºF": "°F", kB: "KB",
};

const unitKey = (u: string): string => UNIT_ALIASES[u] ?? u;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Unidades tras la cifra, la más larga primero («mmHg» antes que «mm», «cm³» antes que «cm»). */
const UNIT_KEYS = [...new Set([...Object.keys(UNITS.es).filter((k) => k !== "$" && k !== "R$" && k !== "US$"), ...Object.keys(UNIT_ALIASES)])]
  .sort((a, b) => b.length - a.length)
  .map(escapeRe)
  .join("|");
const UNIT_AFTER = new RegExp(`(?<![\\d.,${SP}])(${NUM})\\s?(${UNIT_KEYS})(?![\\p{L}\\d])`, "gu");
/** ¿Empieza el texto por una unidad? (para no tomar «500-1000 mg» por un teléfono). */
const STARTS_WITH_UNIT = new RegExp(`^\\s?(?:${UNIT_KEYS}|%)(?![\\p{L}\\d])`, "u");

/**
 * Unidades de dosis: en español, «d,ddd» y «d.ddd» ante ellas se
 * deletrean (N-3, VN-2). La coma y el punto de miles se usan al revés
 * en España y en México; deletreada, la cifra suena igual en las dos
 * convenciones y nadie oye una dosis mil veces mayor o menor.
 */
const DOSE_UNITS = new Set(["mg", "ml", "g", "mcg", "µg", "UI", "IU", "U", "L", "dL"]);

/** Denominadores de las unidades con barra (VN-6): «mg/dL», «km/h», «250 mg/5 ml». */
const PER_DEN: Record<KokoroLang, Record<string, string>> = {
  es: { kg: "kilo", g: "gramo", mg: "miligramo", ml: "mililitro", L: "litro", dL: "decilitro", h: "hora", min: "minuto", s: "segundo", m: "metro", km: "kilómetro", d: "día", "día": "día", "m²": "metro cuadrado", "s²": "segundo al cuadrado" },
  en: { kg: "kilogram", g: "gram", mg: "milligram", ml: "milliliter", L: "liter", dL: "deciliter", h: "hour", min: "minute", s: "second", m: "meter", km: "kilometer", d: "day", day: "day", "m²": "square meter", "s²": "second squared" },
  pt: { kg: "quilo", g: "grama", mg: "miligrama", ml: "mililitro", L: "litro", dL: "decilitro", h: "hora", min: "minuto", s: "segundo", m: "metro", km: "quilômetro", d: "dia", dia: "dia", "m²": "metro quadrado", "s²": "segundo ao quadrado" },
};
const PER_WORD: Record<KokoroLang, string> = { es: "por", en: "per", pt: "por" };
const PER_DAY: Record<KokoroLang, string> = { es: "al día", en: "per day", pt: "por dia" };
const DEN_KEYS = "kg|g|mg|mL|ml|ML|dL|dl|L|l|h|min|s²|s|m²|m|km|d|día|dia|day";
const NUMERATOR_KEYS = "mmol|mcg|µg|μg|mg|kg|g|mL|ml|ML|dL|dl|L|l|km|cm|m|UI|IU|U|kcal";
const PER_UNIT = new RegExp(
  `(?<![\\d.,])(${NUM})\\s?(${NUMERATOR_KEYS})\\/(?:(\\d+(?:[.,]\\d+)?)\\s?)?(${DEN_KEYS})(?![\\p{L}\\d])`,
  "gu",
);

const ABBREVIATIONS: Record<KokoroLang, Array<[RegExp, string]>> = {
  es: [
    [/\bDra\./g, "doctora"], [/\bDr\./g, "doctor"], [/\bSra\./g, "señora"], [/\bSr\./g, "señor"],
    [/\bUd\./g, "usted"], [/\bUds\./g, "ustedes"], [/\betc\./g, "etcétera"], [/\bp\. ?ej\./g, "por ejemplo"],
    [/\baprox\./g, "aproximadamente"], [/\bEE\. ?UU\./g, "Estados Unidos"], [/\bmin\./g, "minutos"],
    [/\bext\./g, "extensión"],
  ],
  en: [
    [/\bMrs\./g, "missus"], [/\bMr\./g, "mister"], [/\bMs\./g, "miz"], [/\bDr\./g, "doctor"],
    [/\be\.g\./g, "for example"], [/\bi\.e\./g, "that is"], [/\betc\./g, "et cetera"], [/\bvs\./g, "versus"],
    [/\bapprox\./g, "approximately"], [/\bmin\./g, "minutes"], [/\bext\./g, "extension"],
  ],
  pt: [
    [/\bSra\./g, "senhora"], [/\bSr\./g, "senhor"], [/\bDra\./g, "doutora"], [/\bDr\./g, "doutor"],
    [/\betc\./g, "etcétera"], [/\bp\. ?ex\./g, "por exemplo"], [/\baprox\./g, "aproximadamente"],
    [/\bmin\./g, "minutos"], [/\bext\./g, "ramal"],
  ],
};

const NUMBER_WORD: Record<KokoroLang, string> = { es: "número", en: "number", pt: "número" };
/** «Capítulo IV»: detrás de estas palabras, las letras son un número y no una vía de inyección. */
const ROMAN_AFTER = /(?<![\p{L}])((?:cap[ií]tulo|tomo|siglo|s[ée]culo|parte|fase|etapa|grado|tipo|chapter|volume|part|phase|stage|grade|type)s?)\s+([IVX]{1,6})(?![\p{L}\d])/giu;
const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10 };
function romanValue(r: string): number | null {
  if (!/^X{0,3}(?:IX|IV|V?I{0,3})$/.test(r) || !r) return null;
  return [...r].reduce((sum, c, i) => sum + (ROMAN[c]! < (ROMAN[r[i + 1]!] ?? 0) ? -ROMAN[c]! : ROMAN[c]!), 0);
}
/** «N.º 7», «c/u», «s/n», «tel.»: lo que se escribe corto y se dice entero. */
function shortForms(text: string, lang: KokoroLang): string {
  let s = text
    .replace(/(?<![\p{L}\d])(?:N\.?\s?[º°]|[Nn]ros?\.|#)\s?(?=\d)/gu, `${NUMBER_WORD[lang]} `)
    // «No. 5» solo tras un nombre («paquete No. 5»): «No. 5 mg es mucho» es un «no» y un punto.
    .replace(/(?<=\p{L}\s)No\.\s?(?=\d+(?:\s*(?:$|[,.;:)])))/gu, `${NUMBER_WORD[lang]} `)
    .replace(ROMAN_AFTER, (m, w: string, r: string) => (r === r.toUpperCase() && romanValue(r) ? `${w} ${romanValue(r)}` : m));
  if (lang === "en") return s.replace(/\b[Tt]el\.\s?(?=[+(\d])/g, "telephone ");
  s = s.replace(/(?<![\p{L}\d])c\/u(?![\p{L}\d])/giu, lang === "es" ? "cada uno" : "cada um").replace(/(?<![\p{L}\d])s\/n(?![\p{L}\d])/giu, lang === "es" ? "sin número" : "sem número");
  return s.replace(/\b([Tt])el\.\s?(?=[+(\d])/g, (_m, c: string) => `${c === "T" ? "Teléfono" : "teléfono"} `.replace("é", lang === "pt" ? "e" : "é")).replace(/\b([Tt])emp\.(?=\s)/g, "$1emperatura");
}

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
/** Siglas con vocales que de todos modos se deletrean («IM», «IV»: las vías de una inyección). */
const SPELLED = new Set(["OMS", "DNI", "USB", "IA", "UCI", "UE", "EUA", "ADN", "ARN", "IMSS", "SUS", "OEA", "AI", "OK", "IM", "IV"]);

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

/**
 * La fracción de un decimal, ya separada de su parte entera.
 * N-7 (VERIF-N-CLAUDE 2026-12-19): en inglés se lee SIEMPRE cifra
 * a cifra («0.250» → «zero point two five zero», nunca «twenty-five»:
 * la fracción no es una cantidad con nombre propio en la lectura en
 * voz alta inglesa, y leerla como cardinal cambiaba el valor oído en
 * las dosis). El dinero no pasa por aquí: sus centavos los lee
 * readMoney con cardinal directo, y quedan intactos.
 */
function readFraction(frac: string, lang: KokoroLang): string {
  if (lang === "en") return digitByDigit(frac, lang);
  // Fracción de tres dígitos (PREP-VOZ §3.3): se lee como cardinal
  // de la fracción — en es por su valor, sin los ceros finales
  // (0,500 = 0,5: «cinco»; 0,250: «veinticinco»), y en pt entera,
  // por milésimas («quinhentos»).
  if (frac.length === 3 && lang === "pt") return cardinal(Number(frac), lang);
  if (frac.length === 3) {
    const trimmed = frac.replace(/0+$/, "");
    return trimmed !== "" && !trimmed.startsWith("0") ? cardinal(Number(trimmed), lang) : digitByDigit(frac, lang);
  }
  return frac.length <= 2 && !frac.startsWith("0") ? cardinal(Number(frac), lang) : digitByDigit(frac, lang);
}

/**
 * El valor entero de una cifra que se lee como cantidad, o null si se
 * lee de otro modo (decimal, código con cero delante, teléfono). Es la
 * cifra a la que se le puede dar género y apócope (VN-8).
 */
function integerValue(raw: string, lang: KokoroLang): number | null {
  if (raw.includes(SP)) {
    const n = Number(raw.replace(/\D/g, ""));
    return n <= MAX_CARDINAL ? n : null;
  }
  if (/^\d+$/.test(raw)) {
    if (raw.length > 1 && raw.startsWith("0")) return null;
    if (raw.length >= 7 && !roundLongNumber(raw)) return null;
    const n = Number(raw);
    return n <= MAX_CARDINAL ? n : null;
  }
  if (/^\d{1,3}([.,]\d{3})+$/.test(raw) && !/^0/.test(raw)) {
    const sep = raw.match(/[.,]/)![0];
    const parts = raw.split(sep).length;
    if (parts > 2 || (lang === "en" ? sep === "," : sep === "." || lang === "es")) {
      const n = Number(raw.split(sep).join(""));
      return n <= MAX_CARDINAL ? n : null;
    }
  }
  return null;
}

/**
 * VN-15: siete cifras o más sin separador son casi siempre un teléfono
 * o un código, y se deletrean; pero una cifra redonda («1000000»,
 * «21000000») es una cantidad. Redonda: dos cifras distintas de cero
 * como mucho.
 */
function roundLongNumber(digits: string): boolean {
  return !digits.startsWith("0") && digits.replace(/0/g, "").length <= 2;
}

/**
 * Un entero con su concordancia (VN-8). `g` es el género del
 * sustantivo que sigue: «m» apocopa («un miligramo», «veintiún días»,
 * «treinta y un días»), «f» feminiza («una hora», «doscientas gotas»,
 * «duas horas», «duzentas gramas» no: «grama» es masculino en pt).
 */
function cardinalAgree(n: number, lang: KokoroLang, g: Gender | null): string {
  const w = cardinal(n, lang);
  if (!g || lang === "en") return w;
  // La concordancia no pasa de los millones: «doscientos millones de
  // personas» va en masculino porque concuerda con «millones».
  const cut = w.search(lang === "es" ? /(?:millón|millones|billón|billones)(?!.*(?:millón|millones|billón|billones))/ : /(?:milhão|milhões|bilhão|bilhões|trilhão|trilhões)(?!.*(?:milhão|milhões|bilhão|bilhões|trilhão|trilhões))/);
  const headEnd = cut === -1 ? 0 : w.indexOf(" ", cut) === -1 ? w.length : w.indexOf(" ", cut);
  const head = w.slice(0, headEnd);
  let tail = w.slice(headEnd);
  if (lang === "es") {
    if (g === "m") tail = tail.replace(/veintiuno$/, "veintiún").replace(/(^| )uno$/, "$1un");
    else {
      tail = tail
        .replace(/\b(dos|tres|cuatro|seis|ocho)cientos\b/g, "$1cientas")
        .replace(/\bquinientos\b/g, "quinientas")
        .replace(/\bsetecientos\b/g, "setecientas")
        .replace(/\bnovecientos\b/g, "novecientas")
        .replace(/veintiuno$/, "veintiuna")
        .replace(/(^| )uno$/, "$1una");
    }
  } else if (g === "f") {
    tail = tail
      .replace(/(^| )um(?= |$)/g, "$1uma")
      .replace(/(^| )dois(?= |$)/g, "$1duas")
      .replace(/\b(duz|trez|quatroc|quinh|seisc|setec|oitoc|novec)entos\b/g, "$1entas");
  }
  return head + tail;
}

/** Una cifra ante un sustantivo de género `g`: con concordancia si es un entero, como siempre si no. */
function readAmount(raw: string, lang: KokoroLang, g: Gender | null): string {
  const n = integerValue(raw, lang);
  return n === null ? readNumber(raw, lang, { service: false }) : cardinalAgree(n, lang, g ?? "m");
}

/**
 * Lee un número escrito con su separador de miles y decimales.
 * `service: false` cuando la cifra es una cantidad (va ante una
 * unidad): «112 mg» son ciento doce miligramos, no el 112.
 */
function readNumber(raw: string, lang: KokoroLang, opts: { service?: boolean } = {}): string {
  const words = WORDS[lang];
  if (raw.includes(SP)) {
    const n = integerValue(raw, lang);
    return n === null ? digitByDigit(raw, lang) : cardinal(n, lang);
  }
  // Clase A (PREP-VOZ): miles y decimales en la misma cifra, con la
  // forma de cada idioma — «1.234,56» / «1.250,75» en es y pt;
  // «1,234.56» / «2,500.5» en en. Sin esta rama, las dos ramas
  // viejas se repartían la cifra y los separadores desaparecían:
  // «2.500,5» se leía «veinticinco mil cinco» (×10).
  // En es/pt la fracción de la forma vale 1–2 dígitos: con tres
  // («1.234,567») la forma ya no se distingue de los miles puros
  // con separadores mezclados, y manda la caída segura de la
  // clase J (cifra a cifra, nunca vacío).
  if (raw.includes(".") && raw.includes(",")) {
    if (lang === "en") {
      const a = raw.match(/^(\d{1,3}(?:,\d{3})+)\.(\d+)$/);
      if (a) return `${cardinal(Number(a[1].replace(/,/g, "")), lang)} ${words.point} ${readFraction(a[2], lang)}`;
    } else {
      const a = raw.match(/^(\d{1,3}(?:\.\d{3})+),(\d{1,2})$/);
      if (a) return `${cardinal(Number(a[1].replace(/\./g, "")), lang)} ${words.comma} ${readFraction(a[2], lang)}`;
    }
    // Clase J: separadores mezclados sin forma reconocible ⇒
    // cifra a cifra. Antes, la regex de miles los admitía,
    // Number(«1234,567») daba NaN y cardinal(NaN) devolvía la
    // cadena vacía: la cifra desaparecía de la lectura en silencio.
    return digitByDigit(raw.replace(/\D/g, ""), lang);
  }
  // Miles con punto o coma y grupos de tres exactos: 1.000 / 1,000 / 12.500.000
  // Clase B (PREP-VOZ 2026-12-19): un grupo inicial «0» nunca es
  // miles — ningún número de miles empieza por 0 — así que «0,500»
  // no entra en esta rama: es el decimal 0,5. La guarda mira el
  // primer dígito, no «0» seguido de separador: «00,500»
  // (SP3-VOZ-N1) también es decimal, no quinientos.
  // VN-2: en inglés el punto es SIEMPRE decimal: «3.785 L» son tres
  // litros y pico, no tres mil. Solo con dos puntos o más
  // («1.000.000») la cifra no puede ser un decimal y es de miles.
  if (/^\d{1,3}([.,]\d{3})+$/.test(raw) && !/^0/.test(raw)) {
    const n = integerValue(raw, lang);
    if (n !== null) return cardinal(n, lang);
    if (raw.split(/[.,]/).length > 2) return digitByDigit(raw, lang);
  }
  const dec = raw.match(/^(\d+)([.,])(\d+)$/);
  if (dec) {
    const [, int, sep, frac] = dec;
    const sepWord = sep === "." ? words.point : words.comma;
    // La parte entera con ceros a la izquierda («00,500») se lee por
    // su valor: readInteger la deletrearía («cero cero coma…»).
    const intWords = int.length > 1 && int.startsWith("0") ? cardinal(Number(int), lang) : readInteger(int, lang, opts);
    return `${intWords} ${sepWord} ${readFraction(frac, lang)}`;
  }
  return readInteger(raw.replace(/[.,]/g, ""), lang, opts);
}

function readInteger(digits: string, lang: KokoroLang, opts: { service?: boolean } = {}): string {
  if (opts.service !== false && DIGIT_BY_DIGIT_NUMBERS.includes(digits)) return digitByDigit(digits, lang);
  // Un cero delante o 7 cifras seguidas o más: un código o un teléfono
  // (salvo una cantidad redonda, VN-15).
  if (digits.length > 1 && digits.startsWith("0")) return digitByDigit(digits, lang);
  if (digits.length >= 7 && (!roundLongNumber(digits) || Number(digits) > MAX_CARDINAL)) return digitByDigit(digits, lang);
  return cardinal(Number(digits), lang);
}

/**
 * Una hora. En español y portugués las horas son femeninas («la una y
 * diez», «às duas e trinta», «las veintiuna»).
 */
function readTime(h: string, m: string, lang: KokoroLang): string {
  const hour = lang === "en" ? cardinal(Number(h), lang) : cardinalAgree(Number(h), lang, "f");
  const min = Number(m);
  if (min === 0) return `${hour} ${WORDS[lang].oclock}`;
  if (lang === "en") return `${hour} ${min < 10 ? `oh ${cardinal(min, "en")}` : cardinal(min, "en")}`;
  return `${hour} ${WORDS[lang].and} ${cardinal(min, lang)}`;
}

/** VN-4: «a. m.» y «p. m.» en español y portugués, con la parte del día. */
function dayPart(h: number, pm: boolean, lang: "es" | "pt"): string {
  if (lang === "es") {
    if (!pm) return h === 12 ? "de la noche" : h <= 5 ? "de la madrugada" : "de la mañana";
    return h === 12 ? "del mediodía" : h <= 7 ? "de la tarde" : "de la noche";
  }
  if (!pm) return h === 12 ? "da noite" : h <= 5 ? "da madrugada" : "da manhã";
  return h === 12 ? "do meio-dia" : h <= 6 ? "da tarde" : "da noite";
}

/** Palabras de un texto que avisan de que «1:10» es una proporción y no una hora (VN-7). */
const RATIO_CONTEXT = /(?:dilu|propor|ratio|raz[oó]n|mezcl|mistur|\bmix|bleach|lej[ií]a|cloro|sanit[aá]ria|\bpartes?\b|\bparts?\b)/i;
/** Palabras justo antes de una hora. */
const TIME_CONTEXT = /(?:^|[^\p{L}])(?:las?|at|from|until|till|by|às|as|das|até|son|desde|hasta)\s$/iu;

const CENTS: Record<KokoroLang, [string, string, string]> = {
  es: ["con", "centavo", "centavos"],
  en: ["and", "cent", "cents"],
  pt: ["e", "centavo", "centavos"],
};
/** Los céntimos del euro no son «centavos» en español ni en portugués. */
const EURO_CENTS: Record<KokoroLang, [string, string]> = {
  es: ["céntimo", "céntimos"],
  en: ["cent", "cents"],
  pt: ["cêntimo", "cêntimos"],
};

/** «R$ 20,50» → «vinte reais e cinquenta centavos». */
function readMoney(amount: string, cur: string, lang: KokoroLang): string {
  const m = amount.match(/^(\d[\d.,]*?)[.,](\d{2})$/);
  if (m && !/^\d{1,3}([.,]\d{3})+$/.test(amount)) {
    const [, int, cents] = m;
    const [joiner, one, many] = CENTS[lang];
    const [eOne, eMany] = EURO_CENTS[lang];
    const intWords = `${readAmount(int, lang, "m")} ${unitWord(cur, int, lang)}`;
    const c = Number(cents);
    const centWord = cur === "€" ? (c === 1 ? eOne : eMany) : c === 1 ? one : many;
    return c === 0 ? intWords : `${intWords} ${joiner} ${cardinalAgree(c, lang, "m")} ${centWord}`;
  }
  return `${readAmount(amount, lang, "m")} ${unitWord(cur, amount, lang)}`;
}

function unitWord(unit: string, amount: string, lang: KokoroLang): string {
  const [one, many] = UNITS[lang][unitKey(unit)];
  return amount.trim() === "1" ? one : many;
}

const unitGender = (unit: string, lang: KokoroLang): Gender => UNITS[lang][unitKey(unit)]?.[2] ?? "m";

const MONTHS: Record<KokoroLang, string[]> = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};

/**
 * Una fecha en palabras (clase F de PREP-VOZ). En es/pt, día/mes/año
 * como se escribe en Europa y América Latina; en en, mes/día como
 * está escrito. El año va como cardinal en es/pt y por pares en en.
 * `shortYear`: año de dos cifras («10/05/26»: «del veintiséis»).
 */
function readDate(day: number, month: number, year: number | null, lang: KokoroLang, shortYear = false): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const name = MONTHS[lang][month - 1];
  if (lang === "en") {
    const base = `${name} ${ordinal(day, "en")}`;
    if (year === null) return base;
    return `${base}, ${shortYear ? cardinal(year, "en") : (englishYear(year) ?? cardinal(year, "en"))}`;
  }
  const base = `${cardinal(day, lang)} de ${name}`;
  if (year === null) return base;
  return `${base} ${shortYear && lang === "es" ? "del" : "de"} ${cardinal(year, lang)}`;
}

/** Fracciones con nombre propio (clase E de PREP-VOZ; VN-3 las amplía y les da género). */
const NAMED_FRACTIONS: Record<KokoroLang, Record<string, string>> = {
  es: {
    "1/2": "medio", "1/3": "un tercio", "2/3": "dos tercios", "1/4": "un cuarto", "3/4": "tres cuartos",
    "1/8": "un octavo", "3/8": "tres octavos", "5/8": "cinco octavos", "7/8": "siete octavos", "1/10": "un décimo",
  },
  en: {
    "1/2": "one half", "1/3": "one third", "2/3": "two thirds", "1/4": "one quarter", "3/4": "three quarters",
    "1/8": "one eighth", "3/8": "three eighths", "5/8": "five eighths", "7/8": "seven eighths", "1/10": "one tenth",
  },
  pt: {
    "1/2": "meio", "1/3": "um terço", "2/3": "dois terços", "1/4": "um quarto", "3/4": "três quartos",
    "1/8": "um oitavo", "3/8": "três oitavos", "5/8": "cinco oitavos", "7/8": "sete oitavos", "1/10": "um décimo",
  },
};
const UNICODE_FRACTIONS: Record<string, string> = {
  "½": "1/2", "⅓": "1/3", "⅔": "2/3", "¼": "1/4", "¾": "3/4", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8", "⅒": "1/10",
};
const FRACTION_CHARS = Object.keys(UNICODE_FRACTIONS).join("");
const SLASH_FRACTIONS = "1\\/10|1\\/2|1\\/3|2\\/3|1\\/4|3\\/4|1\\/8|3\\/8|5\\/8|7\\/8";

/** «medio» / «media», «meio» / «meia»; en inglés, «and a half» tras un entero. */
function fractionWords(key: string, lang: KokoroLang, g: Gender | null, afterWhole: boolean): string {
  if (key === "1/2") {
    if (lang === "en") return afterWhole ? "a half" : "one half";
    if (lang === "es") return g === "f" ? "media" : "medio";
    return g === "f" ? "meia" : "meio";
  }
  return NAMED_FRACTIONS[lang][key];
}

/**
 * Sustantivos que se cuentan a menudo en una respuesta, con su género
 * (VN-8). Solo una lista: adivinar por la terminación cambiaba verbos
 * («la opción 1 cuesta» no es «una cuesta»).
 */
const NOUN_GENDER: Record<"es" | "pt", { f: Set<string>; m: Set<string> }> = {
  es: {
    f: new Set(
      ("hora horas vez veces gota gotas cucharada cucharadas cucharadita cucharaditas taza tazas pastilla pastillas " +
        "tableta tabletas cápsula cápsulas dosis semana semanas persona personas unidad unidades botella botellas " +
        "lata latas ampolla ampollas noche noches mañana mañanas tarde tardes página páginas mujer mujeres niña niñas " +
        "opción opciones parte partes porción porciones ración raciones toma tomas inyección inyecciones caja cajas " +
        "pila pilas vela velas compresión compresiones ventilación ventilaciones insuflación insuflaciones " +
        "respiración respiraciones llamada llamadas línea líneas milla millas libra libras onza onzas pulgada pulgadas " +
        "bolsa bolsas hoja hojas comida comidas fruta frutas manzana manzanas naranja naranjas cebolla cebollas " +
        "papa papas patata patatas galleta galletas manta mantas linterna linternas cerilla cerillas pieza piezas " +
        "jeringa jeringas venda vendas gasa gasas aspirina aspirinas calorías caloría kilocalorías kilocaloría " +
        "vuelta vueltas serie series repetición repeticiones").split(" "),
    ),
    m: new Set(
      ("comprimido comprimidos minuto minutos segundo segundos día días año años mes meses litro litros vaso vasos " +
        "niño niños kilo kilos paso pasos metro metros euro euros peso pesos dólar dólares grado grados centavo centavos " +
        "punto puntos hombre hombres adulto adultos bebé bebés hijo hijos plato platos huevo huevos diente dientes " +
        "trago tragos sorbo sorbos parche parches supositorio supositorios inhalador inhaladores ciclo ciclos " +
        "intento intentos mililitro mililitros gramo gramos miligramo miligramos kilómetro kilómetros " +
        "centímetro centímetros herido heridos paciente pacientes").split(" "),
    ),
  },
  pt: {
    f: new Set(
      ("hora horas vez vezes gota gotas colher colheres colherada colheradas xícara xícaras pílula pílulas " +
        "cápsula cápsulas dose doses semana semanas pessoa pessoas unidade unidades garrafa garrafas noite noites " +
        "manhã manhãs tarde tardes página páginas mulher mulheres criança crianças menina meninas opção opções " +
        "parte partes porção porções injeção injeções caixa caixas pilha pilhas vela velas lata latas compressão " +
        "compressões ventilação ventilações respiração respirações ligação ligações linha linhas milha milhas " +
        "libra libras onça onças polegada polegadas bolsa bolsas folha folhas refeição refeições fruta frutas " +
        "maçã maçãs banana bananas laranja laranjas cebola cebolas batata batatas ampola ampolas mamadeira mamadeiras " +
        "fralda fraldas calorias caloria quilocalorias quilocaloria volta voltas série séries repetição repetições " +
        "seringa seringas").split(" "),
    ),
    m: new Set(),
  },
};

function nounGender(word: string, lang: KokoroLang): Gender | null {
  if (lang === "en") return null;
  const w = word.toLowerCase();
  const table = NOUN_GENDER[lang];
  if (table.f.has(w)) return "f";
  if (table.m.has(w)) return "m";
  return null;
}

/** Cuánto texto alrededor de una cifra miran las pasadas (acotado: nada cuadrático). */
const LOOK = 40;

const UNIT_AT_START = new RegExp(`^\\s?(${UNIT_KEYS})(?![\\p{L}\\d])`, "u");

/** El género de lo que sigue a una cifra: una unidad o un sustantivo de la lista. */
function genderAfter(after: string, lang: KokoroLang): Gender | null {
  const unit = after.match(UNIT_AT_START);
  if (unit) return unitGender(unit[1], lang);
  const word = after.match(/^\s+(\p{L}+)/u);
  return word ? nounGender(word[1], lang) : null;
}

/** Deletrea un trozo de letras para los tokens mixtos de la clase J. */
function spellChunk(chunk: string, lang: KokoroLang): string {
  if (lang === "en") return [...chunk].join(" ");
  const names = LETTER_NAMES[lang];
  return [...chunk].map((c) => names[c.toUpperCase()] ?? c).join(" ");
}

/** La palabra más larga que se lee (la más larga del inglés corriente tiene 45). */
export const MAX_WORD_LETTERS = 48;
const LONG_WORD = new RegExp(`[\\p{L}\\p{M}'’]{${MAX_WORD_LETTERS + 1},}`, "gu");

/**
 * VN-3: «<», «>», «≤», «≥», «~», «≈», «±» ante una cifra pasan a
 * palabras. Lo usan las dos voces: Kokoro aquí y la del sistema en
 * prepareForSystemVoice.
 */
function signsToWords(s: string, lang: KokoroLang): string {
  return s
    .replace(/<=/g, "≤")
    .replace(/>=/g, "≥")
    .replace(new RegExp(`(^|[^\\p{L}\\p{N}<>=])([<>≤≥~≈±])\\s?(?=[-−+]?[\\d${FRACTION_CHARS}])`, "gu"), (_m, pre: string, sign: string) => `${pre} ${SIGNS[lang][sign]} `);
}

/**
 * Fracciones (VN-3): «½», «2 ½», «3 1/2», «1/3 de taza». Con el
 * género del sustantivo que sigue («media taza», «meia hora») y con
 * «de» delante de un sustantivo en español y portugués («un cuarto de
 * taza»), salvo la mitad («medio comprimido»).
 */
function fractionsToWords(s: string, lang: KokoroLang): string {
  const FRAC = `(?:[${FRACTION_CHARS}]|${SLASH_FRACTIONS})`;
  const re = new RegExp(`(?<![\\d.,\\/])(?:(\\d+)(?:\\s?(?=[${FRACTION_CHARS}])|\\s(?=${SLASH_FRACTIONS})))?(${FRAC})(?![\\d\\/])`, "gu");
  return s.replace(re, (_m, whole: string | undefined, frac: string, offset: number, all: string) => {
    const key = UNICODE_FRACTIONS[frac] ?? frac;
    const after = all.slice(offset + _m.length, offset + _m.length + LOOK);
    const g = genderAfter(after, lang);
    const word = fractionWords(key, lang, g, whole !== undefined);
    const nextWord = after.match(/^\s+(\p{L}+)/u)?.[1]?.toLowerCase();
    const needsOf = lang !== "en" && key !== "1/2" && whole === undefined && nextWord !== undefined && nextWord !== "de" && g !== null;
    const tail = needsOf ? ` ${WORDS[lang].ofFraction}` : "";
    if (whole === undefined) return ` ${word}${tail} `;
    return ` ${readAmount(whole, lang, g)} ${WORDS[lang].and} ${word} `;
  });
}

/**
 * Teléfonos y números de servicio (VN-1, VN-5): los grupos de cifras
 * que se marcan, cada uno con sus cifras. `say` decide cómo suenan: con
 * Kokoro, cifra a cifra en palabras; con la voz del sistema, las cifras
 * separadas para que el motor no lea cantidades.
 */
function servicePhones(s: string, lang: KokoroLang, say: (groups: string[]) => string): string {
  const groupsOf = (m: string) => m.match(/\d+/g) ?? [];
  // Prefijo internacional: «+1 520 555 0123», «+34 612 345 678».
  s = s.replace(/(?<![\w+])\+\s?(\d{1,3})((?:[ .-]?\(?\d{1,5}\)?){2,6})(?!\d)/g, (m) => ` ${WORDS[lang].plus} ${say(groupsOf(m))} `);
  // Prefijo de zona entre paréntesis: «(520) 555-0123», «(11) 5555-1234».
  s = s.replace(/\((\d{2,3})\)\s?(\d{3,5})[\s.-]?(\d{4})(?!\d)/g, (m) => ` ${say(groupsOf(m))} `);
  // Códigos postales y extensiones.
  s = s.replace(/\b(CP|C\.P\.|ZIP|CEP)\s?(\d{4,5}(?:-\d{3,4})?)\b/g, (_m, p: string, code: string) => `${p} ${say(groupsOf(code))} `);
  s = s.replace(/\b(extensión|extension|ramal)\s?(\d{1,6})\b/gi, (_m, w: string, code: string) => `${w} ${say([code])} `);
  // Tras «llama», «call», «ligue», «teléfono»…: lo que sigue se marca.
  s = s.replace(
    /(?<!\p{L})((?:llam|call|dial|text|ligu|liga|disqu|disca)\p{L}*(?:\s+(?:al|a|el|to|para|o|ao|pro|on))?\s+|(?:tel[eé]fono|telefone|phone|tel\.|whatsapp|celular|m[oó]vil)\s*:?\s*)(\d(?:[\d -]{1,14}\d)?)(?![ -]?\d|[.,]\d|\s?(?:mg|ml|kg|km|veces|vezes|times|%))/giu,
    (m, pre: string, num: string) => {
      const groups = groupsOf(num);
      const digits = groups.join("");
      if (digits.length < 3) return m;
      return `${pre}${say(groups)} `;
    },
  );
  // «555-1234», «5555-1234» (VN-1): no es un rango. Un rango de verdad
  // lleva cifras redondas («1000-1500 kcal») o años («1998-2005»), o una
  // unidad detrás.
  s = s.replace(new RegExp(`(?<![\\d.,${SP}-])(\\d{3,5})\\s?[-–]\\s?(\\d{4})(?![\\d.,${SP}])`, "g"), (m, a: string, b: string, offset: number, all: string) => {
    const na = Number(a);
    const nb = Number(b);
    if (na % 50 === 0 && nb % 50 === 0) return m;
    if (a.length === 4 && na >= 1000 && na <= 2100 && nb >= 1000 && nb <= 2100 && nb > na) return m;
    if (STARTS_WITH_UNIT.test(all.slice(offset + m.length, offset + m.length + LOOK))) return m;
    return ` ${say([a, b])} `;
  });
  return s;
}

/**
 * VN-10: las direcciones web no se leen, tampoco entre paréntesis o
 * signos de cita, ni sin «https://» («www.cdc.gov/…», «cdc.gov/x»).
 * La usan las dos voces (cleanForSpeech en tts.ts).
 */
export function stripWebAddresses(text: string): string {
  return text
    .replace(/(^|[\s(<«"'\[¿¡:])(?:https?:\/\/|www\.)[^\s)>»"'\]]+/giu, "$1")
    .replace(/(^|[\s(<«"'\[¿¡:])[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|gov|edu|int|info|io|app|es|mx|br|ar|cl|co|pe|uy|ve|pt|uk|us|eu|ca)\/[^\s)>»"'\]]*/giu, "$1")
    .replace(/\(\s*\)|<\s*>|\[\s*\]|«\s*»/g, " ");
}

/**
 * Para la voz del sistema (VN-5, VN-3): el motor del teléfono lee las
 * cifras solo, pero lee «988» como cantidad y «< 5» o «½» a su manera
 * (o nada). Aquí van a palabras los signos y las fracciones, y los
 * números de emergencia, las líneas de crisis y los teléfonos se
 * separan cifra a cifra para que se digan como se marcan.
 */
export function prepareForSystemVoice(text: string, lang: KokoroLang): string {
  const spaced = (groups: string[]) => groups.map((g) => [...g].join(" ")).join(", ");
  let s = signsToWords(text, lang);
  s = fractionsToWords(s, lang);
  s = servicePhones(s, lang, spaced);
  s = s.replace(/\b\d{2,4}(?:[- ]\d{2,4}){2,}\b/g, (m) => spaced(m.match(/\d+/g) ?? []));
  s = s.replace(new RegExp(`(?<![\\d.,])(\\d{3})(?!\\d|[.,]\\d|\\s?(?:${UNIT_KEYS}|%)(?![\\p{L}\\d]))`, "gu"), (m, d: string) =>
    DIGIT_BY_DIGIT_NUMBERS.includes(d) || d.startsWith("0") ? spaced([d]) : m,
  );
  return s.replace(/[ \t]{2,}/g, " ").replace(/ ([.,;:!?)])/g, "$1").trim();
}

/** VO-1 (auditoría 2026-12-29): «1980s» son los años ochenta, no «1980 seconds». */
function decadesToWords(text: string, lang: KokoroLang): string {
  if (lang !== "en") {
    return text.replace(/(?<=(?:^|[^\p{L}])(?:los|años|as|os|anos|década de(?: los)?)\s)((?:1[1-9]|20)?\d0)['’]?s(?![\p{L}\d])/giu, "$1");
  }
  const plural = (w: string) => (/y$/.test(w) ? w.replace(/y$/, "ies") : `${w}s`);
  return text
    .replace(/(?<![\d.,$])((?:1[1-9]|20)\d0)['’]?s(?![\p{L}\d])/gu, (_m, y: string) => plural(englishYear(Number(y)) ?? cardinal(Number(y), "en")))
    .replace(/(?:(\bthe\s+)|(?<![\p{L}\d])['’])([2-9]0)['’]?s(?![\p{L}\d])/giu, (_m, the: string | undefined, y: string) => `${the ?? ""}${plural(cardinal(Number(y), "en"))}`);
}

const VERSION_WORD: Record<KokoroLang, string> = { es: "versión", en: "version", pt: "versão" };
/** VO-4: «v0.1.160» es una versión, no «cero, mil ciento sesenta». */
function versionsToWords(text: string, lang: KokoroLang): string {
  return text.replace(/(?<![\p{L}\d.,])v\.?\s?(\d{1,5}(?:\.\d{1,5}){1,4})(?![\d\p{L}])(?!\.\d)/giu, (_m, v: string, at: number, all: string) =>
    `${/vers(?:i[óo]n|[ãa]o)\s$/iu.test(all.slice(Math.max(0, at - 9), at)) ? "" : `${VERSION_WORD[lang]} `}${v.split(".").map((g) => cardinal(Number(g), lang)).join(` ${WORDS[lang].point} `)}`,
  );
}

const POWER_WORD: Record<KokoroLang, string> = { es: "elevado a", en: "to the power of", pt: "elevado a" };
const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** VO-3: «10^6» y «10⁶» son una potencia, no «diez seis». */
function powersToWords(text: string, lang: KokoroLang): string {
  const say = (exp: string, neg: boolean) => ` ${POWER_WORD[lang]} ${neg ? `${WORDS[lang].minus} ` : ""}${cardinal(Number(exp), lang)} `;
  return text
    .replace(/(?<=[\d\p{L})])\s?\^\s?[({]?([-−+]?)(\d{1,3})[)}]?(?!\d)/gu, (_m, sign: string, exp: string) => say(exp, sign === "-" || sign === "−"))
    .replace(/(?<=\d)(⁻?)([⁰¹²³⁴⁵⁶⁷⁸⁹]{1,3})/gu, (_m, neg: string, exp: string) => say([...exp].map((c) => SUPERSCRIPT.indexOf(c)).join(""), neg !== ""));
}

/** Los códigos de moneda que se escriben junto a la cifra: [singular, plural]. */
const CURRENCY_CODES: Record<KokoroLang, Record<string, [string, string]>> = {
  es: { USD: ["dólar", "dólares"], EUR: ["euro", "euros"], MXN: ["peso mexicano", "pesos mexicanos"], COP: ["peso colombiano", "pesos colombianos"], ARS: ["peso argentino", "pesos argentinos"], CLP: ["peso chileno", "pesos chilenos"], CUP: ["peso cubano", "pesos cubanos"], BRL: ["real", "reales"], CAD: ["dólar canadiense", "dólares canadienses"] },
  en: { USD: ["US dollar", "US dollars"], EUR: ["euro", "euros"], MXN: ["Mexican peso", "Mexican pesos"], COP: ["Colombian peso", "Colombian pesos"], ARS: ["Argentine peso", "Argentine pesos"], CLP: ["Chilean peso", "Chilean pesos"], CUP: ["Cuban peso", "Cuban pesos"], BRL: ["Brazilian real", "Brazilian reais"], CAD: ["Canadian dollar", "Canadian dollars"] },
  pt: { USD: ["dólar", "dólares"], EUR: ["euro", "euros"], MXN: ["peso mexicano", "pesos mexicanos"], COP: ["peso colombiano", "pesos colombianos"], ARS: ["peso argentino", "pesos argentinos"], CLP: ["peso chileno", "pesos chilenos"], CUP: ["peso cubano", "pesos cubanos"], BRL: ["real", "reais"], CAD: ["dólar canadense", "dólares canadenses"] },
};
const CODES = "USD|EUR|MXN|COP|ARS|CLP|CUP|BRL|CAD";
const AMOUNT = "\\d[\\d.,]{0,20}\\d|\\d";
const CODE_AFTER = new RegExp(`(?<![\\p{L}\\d.,$€])(?:US\\$|R\\$|\\$|€)?\\s?(${AMOUNT})\\s?(${CODES})(?![\\p{L}\\d])`, "gu");
const CODE_BEFORE = new RegExp(`(?<![\\p{L}\\d])(${CODES})\\s?\\$?\\s?(${AMOUNT})(?![\\d%])`, "gu");
const SIGN_AND_WORD = new RegExp(`(?<![\\p{L}\\d.,])(?:US\\$|\\$|€)\\s?(?=(?:${AMOUNT})\\s(?:d[óo]lar(?:es)?|dollars?|pesos?|euros?|cents?|centavos?)(?!\\p{L}))`, "giu");
/** VO-2: «$350 USD» son dólares, no «pesos USD»; y «$350 dólares» no lo dice dos veces. */
function currencyCodesToWords(text: string, lang: KokoroLang): string {
  const say = (amount: string, code: string) => {
    const [one, many] = CURRENCY_CODES[lang][code];
    const m = /^(\d[\d.,]*?)[.,](\d{2})$/.exec(amount);
    const whole = m && !/^\d{1,3}([.,]\d{3})+$/.test(amount) ? m[1] : amount;
    const cents = m && whole !== amount ? Number(m[2]) : 0;
    const [joiner, cent, centMany] = CENTS[lang];
    return ` ${readAmount(whole, lang, "m")} ${whole === "1" ? one : many}${cents ? ` ${joiner} ${cardinalAgree(cents, lang, "m")} ${cents === 1 ? cent : centMany}` : ""} `;
  };
  return text
    .replace(SIGN_AND_WORD, "")
    .replace(CODE_AFTER, (_m, amount: string, code: string) => say(amount, code))
    .replace(CODE_BEFORE, (_m, code: string, amount: string) => say(amount, code));
}

/**
 * Pasa a palabras todo lo que no lo es. Devuelve texto con letras,
 * espacios y la puntuación que marca las pausas.
 */
export function normalizeForKokoro(text: string, lang: KokoroLang): string {
  // VN-10: una dirección web se ve en pantalla; leída no sirve.
  let s = stripWebAddresses(text);
  for (const [re, w] of ABBREVIATIONS[lang]) s = s.replace(re, w);
  s = shortForms(s, lang);
  s = decadesToWords(s, lang);
  s = versionsToWords(s, lang);
  s = powersToWords(s, lang);
  s = currencyCodesToWords(s, lang);
  const words = WORDS[lang];
  const digits = (groups: string[]) => digitByDigit(groups.join(""), lang);

  // Fechas antes que la barra y que los teléfonos con guiones
  // (clase F): «10/05/2026» no es una división y «2026-05-10» no
  // es un teléfono. Sin esta pasada, ninguna fecha se leía bien.
  s = s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y: string, mo: string, d: string) =>
    readDate(Number(d), Number(mo), Number(y), lang) ?? m,
  );
  // En inglés, mes/día; si el primero no puede ser un mes, día/mes.
  const dmy = (a: number, b: number, y: number | null, short = false) =>
    lang === "en" ? (readDate(b, a, y, lang, short) ?? readDate(a, b, y, lang, short)) : readDate(a, b, y, lang, short);
  s = s.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (m, a: string, b: string, y: string) => dmy(Number(a), Number(b), Number(y)) ?? m);
  // VN-15: «23.12.2026» (día.mes.año, la forma europea) y «10/05/26».
  s = s.replace(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/g, (m, a: string, b: string, y: string) => readDate(Number(a), Number(b), Number(y), lang) ?? m);
  s = s.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{2})\b(?!\/)/g, (m, a: string, b: string, y: string) => dmy(Number(a), Number(b), Number(y), true) ?? m);

  // Horas en español y portugués con «a. m.» / «p. m.» (VN-4).
  if (lang !== "en") {
    s = s.replace(/(?<![\d.,:])(\d{1,2})(?::([0-5]\d))?\s?([aApP])\.?\s?[mM]\.?(?=[\s,;:!?)]|$)/g, (m, h: string, mm: string | undefined, ap: string) => {
      const hour = Number(h);
      if (hour < 1 || hour > 12) return m;
      const t = mm ? readTime(h, mm, lang).replace(` ${words.oclock}`, "") : cardinalAgree(hour, lang, "f");
      return ` ${t} ${dayPart(hour, ap.toLowerCase() === "p", lang)} `;
    });
  } else {
    // En inglés, «3:45 pm» o «7 a.m.»: las letras se deletrean
    // («pee em»), no se leen como la palabra «pm».
    s = s.replace(/(\d)\s?([ap])\.?\s?m\.?(?=[\s,;:!?)]|$)/gi, (_m, d: string, ap: string) =>
      `${d} ${ap.toLowerCase() === "a" ? "ay" : "pee"} em`,
    );
  }
  // VN-4, VN-7: «14:30 h» es una hora (la «h» no son «treinta horas»),
  // «1:10» tras «diluye» o «30:2» son proporciones, «25:00» no es una
  // hora. Va antes que las unidades, que se comían los minutos.
  s = s.replace(/(?<![\d.,:])(\d{1,2}):(\d{1,3})(?![\d:])(\s?h(?:rs?)?(?![\p{L}\d]))?/gu, (m, a: string, b: string, hSuffix: string | undefined, offset: number, all: string) => {
    const before = all.slice(Math.max(0, offset - 40), offset);
    const validTime = b.length === 2 && Number(a) <= 24 && Number(b) <= 59;
    const timeCue = hSuffix !== undefined || TIME_CONTEXT.test(before);
    const ratio = b.length !== 2 || (!timeCue && (RATIO_CONTEXT.test(before) || a === "1"));
    if (ratio) return ` ${readInteger(a, lang)} ${words.ratio} ${readInteger(b, lang)}${hSuffix ?? ""} `;
    if (validTime) return ` ${readTime(a, b, lang)} `;
    return ` ${readInteger(a, lang)} ${readInteger(b, lang)}${hSuffix ?? ""} `;
  });
  // «14h30» (pt, es).
  s = s.replace(/\b([01]?\d|2[0-3])h([0-5]\d)\b/g, (_m, h: string, mm: string) => ` ${readTime(h, mm, lang)} `);

  // Signos y fracciones (VN-3), antes que el signo menos y la barra.
  s = signsToWords(s, lang);
  s = s.replace(/\s?=\s?(?=[-−]?\d)/g, ` ${words.equals} `);
  s = fractionsToWords(s, lang);
  // El signo menos se resuelve ANTES de la pasada de unidades
  // (clase G): si la unidad se lee primero, el «-» queda como
  // puntuación suelta y «menos» nunca se produce («-5 °C» se oía
  // «- cinco grados centígrados»).
  s = s.replace(/(^|[\s(])[-−](\d)/g, `$1${words.minus} $2`);

  // Teléfonos y números de servicio (VN-1, VN-5), antes que los rangos.
  s = servicePhones(s, lang, digits);
  // VN-15: miles con espacio («10 000», la norma de la RAE). No toma
  // los teléfonos de España en tres grupos de tres («612 345 678»).
  s = s.replace(new RegExp(`(?<![\\d.,${SP}+]|\\d )(?![6-9]\\d\\d \\d{3} \\d{3}(?!\\d))([1-9]\\d{0,2})((?: \\d{3})+)(?![\\d.,]|\\s\\d)`, "g"), (_m, head: string, rest: string) =>
    head + rest.replace(/ /g, SP),
  );
  // Teléfonos con guiones o espacios: 555-123-4567, 1-800-273-8255 → cifra a cifra.
  s = s.replace(/\b(?:\d-)?\d{2,4}(?:[- ]\d{2,4}){2,}\b/g, (m) => digitByDigit(m, lang));
  // «24/7», «#23-45», «10%-20%».
  s = s.replace(/\b24\/7\b/g, lang === "en" ? "twenty-four seven" : lang === "pt" ? "vinte e quatro por sete" : "veinticuatro siete");
  s = s.replace(/#\s?(?=\d)/g, `${words.number} `);
  s = s.replace(/(\d)\s?%\s?[-–]\s?(?=\d)/g, `$1% ${words.to} `);
  // Rangos antes que unidades (clase D): la pasada de unidades se
  // comía el extremo derecho con su unidad y el guion llegaba
  // literal al motor («5-10 mg» → «cinco- diez miligramos»). Una
  // cadena de tres o más cifras con guiones NO es un rango
  // («1-0-1», el esquema de tomas; los teléfonos): se deja entera.
  // El primer extremo empieza donde empieza el número, como en las
  // unidades: buscado desde cada cifra, 4.000 seguidas paraban la
  // pantalla 160 ms en Hermes.
  // VN-1: «5 - 3» con espacios y el segundo menor es una resta; el
  // guion corto «2–3 días» también es un rango; tras «número» es el
  // guion de una dirección («#23-45»).
  s = s.replace(
    new RegExp(`(?<!\\d)(?<!\\d[.,])(\\d[\\d.,]*\\d|\\d)(\\s?)([-–])(\\s?)(\\d[\\d.,]*\\d|\\d)`, "g"),
    (m, a: string, sp1: string, dash: string, sp2: string, b: string, offset: number, whole: string) => {
      // Solo lo que rodea al rango: copiar el texto entero en cada
      // rango hacía cuadrático un texto con miles de ellos.
      const before = whole.slice(Math.max(0, offset - LOOK), offset);
      const after = whole.slice(offset + m.length, offset + m.length + LOOK);
      if (/\d\s?[-–]\s?$/.test(before) || /^\s?[-–]\s?\d/.test(after)) return m;
      if (before.endsWith(`${words.number} `)) return `${a} ${words.dash} ${b}`;
      const value = (x: string) => Number(lang === "en" ? x.replace(/,/g, "") : x.replace(/\./g, "").replace(",", "."));
      if (dash === "-" && sp1 && sp2 && value(b) < value(a)) return `${a} ${words.minus} ${b}`;
      // VN-8: «1-2 horas» es «una a dos horas».
      const g = genderAfter(after, lang);
      const first = g === "f" && integerValue(a, lang) !== null ? readAmount(a, lang, "f") : a;
      return `${first} ${words.to} ${b}`;
    },
  );
  // «1-0-1» (el esquema de tomas): las cifras, sin guiones.
  s = s.replace(/(\d)-(?=\d)/g, "$1 ");
  // «COVID-19»: el guion entre letras y cifras no se lee.
  s = s.replace(/(\p{L})-(?=\d)/gu, "$1 ");
  // La pareja de tensión arterial antes que la barra (clase E):
  // dos cifras de 2–3 dígitos se leen como pareja clínica, sin la
  // palabra de división («120/80» no es «ciento veinte entre
  // ochenta»). En en la pareja SÍ lleva «over», como hoy. VN-15: un
  // primer número por debajo de 50 con un mes válido es una fecha
  // sin año («el 10/05»).
  s = s.replace(/\b(\d{2,3})\/(\d{2,3})\b(\s?mmHg)?/g, (m, a: string, b: string, hg: string | undefined) => {
    if (!hg && a.length === 2 && b.length === 2 && Number(a) < 50) {
      const date = lang === "en" ? readDate(Number(b), Number(a), null, lang) : readDate(Number(a), Number(b), null, lang);
      if (date) return date;
    }
    if (!hg && Number(a) < 50) return m;
    const pair =
      lang === "en"
        ? `${cardinal(Number(a), lang)} over ${cardinal(Number(b), lang)}`
        : lang === "pt"
          ? `${cardinal(Number(a), lang)} por ${cardinal(Number(b), lang)}`
          : `${cardinal(Number(a), lang)}, ${cardinal(Number(b), lang)}`;
    return hg ? ` ${pair} ${UNITS[lang].mmHg[1]} ` : pair;
  });
  // Unidades compuestas con barra antes que la barra y que las
  // unidades simples (clase H): «10 mg/kg» es «diez miligramos
  // por kilo»; sin esta pasada la barra desaparecía y la segunda
  // unidad quedaba suelta («miligramos kg»). VN-6: cualquier
  // denominador de la tabla («mg/dL», «km/h», «m/s») y con su
  // cantidad («250 mg/5 ml», la concentración de un jarabe).
  s = s.replace(PER_UNIT, (_m, amount: string, num: string, denAmount: string | undefined, den: string) => {
    const head = ` ${readAmount(amount, lang, unitGender(num, lang))} ${unitWord(num, amount, lang)}`;
    const denKey = unitKey(den);
    if (denAmount === "24" && denKey === "h") return `${head} ${PER_DAY[lang]} `;
    if (denAmount !== undefined) return `${head} ${PER_WORD[lang]} ${readAmount(denAmount, lang, unitGender(denKey, lang))} ${unitWord(denKey, denAmount, lang)} `;
    return `${head} ${PER_WORD[lang]} ${PER_DEN[lang][denKey] ?? PER_DEN[lang][den]} `;
  });
  // «20 gotas/min»: una palabra por minuto, por hora, por kilo.
  s = s.replace(/(\p{L})\/(min|h|kg|día|dia|day)(?![\p{L}\d])/gu, (_m, l: string, den: string) => `${l} ${PER_WORD[lang]} ${PER_DEN[lang][den]}`);
  // «3 x 4», «x2», «2x» (VN-3) y la notación científica «1e6».
  s = s.replace(/(?<![\p{L}\d.,])(\d+(?:[.,]\d+)?)\s?[x×]\s?(?=\d)/gu, `$1 ${words.times} `);
  s = s.replace(/(?<![\p{L}\d])[x×](?=\d)/gu, lang === "en" ? "times " : lang === "pt" ? "vezes " : "por ");
  s = s.replace(/(?<![\p{L}\d.,])(\d{1,3})[x×](?![\p{L}\d])/gu, (_m, n: string) => {
    if (lang === "en") return ` ${n === "1" ? "one time" : `${cardinal(Number(n), lang)} times`} `;
    return ` ${cardinalAgree(Number(n), lang, "f")} ${n === "1" ? "vez" : lang === "pt" ? "vezes" : "veces"} `;
  });
  s = s.replace(/(?<![\p{L}\d.,])(\d+(?:[.,]\d+)?)[eE]([+-−]?)(\d{1,3})(?![\p{L}\d])/gu, (_m, base: string, sign: string, exp: string) =>
    ` ${readNumber(base, lang)} ${words.sci} ${sign && sign !== "+" ? `${words.minus} ` : ""}${cardinal(Number(exp), lang)} `,
  );
  // «5'10"»: pies y pulgadas.
  s = s.replace(/(?<![\d.,])(\d{1,2})\s?'\s?(\d{1,2})\s?(?:"|'')/g, (_m, ft: string, inch: string) => {
    const unitsFor: Record<KokoroLang, [string, string, string, string, string]> = {
      es: ["pie", "pies", "pulgada", "pulgadas", ""],
      en: ["foot", "feet", "inch", "inches", ""],
      pt: ["pé", "pés", "polegada", "polegadas", " e"],
    };
    const [f1, fN, i1, iN, join] = unitsFor[lang];
    return ` ${readAmount(ft, lang, "m")} ${ft === "1" ? f1 : fN}${join} ${readAmount(inch, lang, "f")} ${inch === "1" ? i1 : iN} `;
  });
  // «Km 12», «el km 12 de la carretera»: el punto kilométrico.
  s = s.replace(/(?<!\d\s?)\b[Kk]m\.?\s(?=\d)/g, `${words.km} `);
  // Tokens mixtos de letras y cifras (clase J): «SpO2», «H2O»,
  // «B12». Sin esta pasada la cifra se pega a la sigla («SpOdos»,
  // «Bdoce») y el motor adivina. Las letras se deletrean y la
  // cifra se lee como número.
  s = s.replace(/\b([A-Za-zÀ-ÿ]{1,5})(\d+)([A-Za-zÀ-ÿ]*)\b/g, (_m, letters: string, digits: string, tail: string) =>
    ` ${spellChunk(letters, lang)} ${readNumber(digits, lang)}${tail ? ` ${spellChunk(tail, lang)}` : ""} `,
  );
  // Monedas antes de la cifra: $100, US$ 5, R$ 20,50, €10.
  s = s.replace(/(US\$|R\$|\$|€)\s?(\d[\d.,]*\d|\d)/g, (_m, cur: string, amount: string) => ` ${readMoney(amount, cur, lang)} `);
  // Unidades tras la cifra: 5 km, 37,5 °C, 20%.
  // «(?<![\d.,])»: la cifra empieza donde empieza el número. Sin eso, una
  // tira larga de cifras se recorre desde cada posición (coste cuadrático:
  // 4.000 cifras pasaban del segundo en Hermes).
  // N-3 (VERIF-N-CLAUDE) y VN-2: en español, «d,ddd» y «d.ddd»
  // (grupo inicial 1–9) ante una unidad de dosis se DELETREAN («1,250
  // mg» → «uno coma dos cinco cero», «1.250 mg» → «uno punto dos cinco
  // cero»): coma y punto de miles se usan al revés en España y en
  // México, y el deletreo suena igual en las dos convenciones, así que
  // nadie oye una dosis mil veces mayor o menor. Sin unidad de dosis
  // no se toca.
  s = s.replace(UNIT_AFTER, (m, amount: string, unitRaw: string) => {
    const unit = unitKey(unitRaw);
    // «mi» en español y portugués es el posesivo («a las 5 mi madre»):
    // solo es la milla tras una cifra con decimales.
    if (unit === "mi" && lang !== "en" && !/[.,]/.test(amount)) return m;
    if (unit === "€") return ` ${readMoney(amount, unit, lang)} `;
    if (lang === "es" && DOSE_UNITS.has(unit)) {
      const n3 = amount.match(/^([1-9])([.,])(\d{3})$/);
      if (n3) return ` ${digitByDigit(n3[1], lang)} ${n3[2] === "," ? words.comma : words.point} ${digitByDigit(n3[3], lang)} ${unitWord(unit, amount, lang)} `;
    }
    return ` ${readAmount(amount, lang, unitGender(unit, lang))} ${unitWord(unit, amount, lang)} `;
  });
  s = s.replace(/(?<![\d.,])(\d[\d.,]*\d|\d)\s?%/g, (_m, amount: string) => ` ${readNumber(amount, lang, { service: false })} ${words.percent} `);
  // Ordinales: 1.º 2ª 3er 1st 2nd; en español también «2do», «4to», «7mo».
  if (lang === "en") {
    s = s.replace(/\b(\d+)(st|nd|rd|th)\b/gi, (_m, n: string) => ordinal(Number(n), "en"));
  } else {
    s = s.replace(/\b(\d+)\.?(º|°|ª|o|a)(?![\p{L}\d])/gu, (_m, n: string, mark: string) =>
      ordinal(Number(n), lang, mark === "ª" || mark === "a"),
    );
    s = s.replace(/\b(\d+)(er|ra|ro)\b/g, (_m, n: string, suf: string) => ordinal(Number(n), lang, suf === "ra"));
    if (lang === "es") {
      s = s.replace(/\b(\d+)(do|da|to|ta|mo|ma|vo|va|no|na)\b/g, (_m, n: string, suf: string) => ordinal(Number(n), lang, suf.endsWith("a")));
    }
  }
  // VN-8: una cifra ante un sustantivo de la lista concuerda con él
  // («un comprimido», «una vez», «treinta y un días», «duas gotas»).
  // En un rango («1 a 2 horas») el femenino va en los dos extremos.
  s = s.replace(
    new RegExp(`(?<![\\d.,${SP}\\p{L}])(\\d{1,6}|[1-9]\\d{0,2}(?:[.,${SP}]\\d{3})+)(?![\\d.,${SP}])(?:(\\s(?:a|o|y|e|ou)\\s)(\\d{1,6})(?![\\d.,${SP}]))?(\\s+)(\\p{L}+)`, "gu"),
    (m, a: string, mid: string | undefined, b: string | undefined, gap: string, noun: string) => {
      const g = nounGender(noun, lang);
      if (!g || integerValue(a, lang) === null) return m;
      if (mid !== undefined && b !== undefined) {
        const first = g === "f" ? readAmount(a, lang, "f") : readNumber(a, lang, { service: false });
        return `${first}${mid}${readAmount(b, lang, g)}${gap}${noun}`;
      }
      return `${readAmount(a, lang, g)}${gap}${noun}`;
    },
  );
  // Signos entre cifras.
  s = s.replace(/(\d)\s?\+\s?(\d)/g, `$1 ${words.plus} $2`);
  s = s.replace(/(^|[\s(])\+(?=\d)/g, `$1${words.plus} `);
  s = s.replace(/(\d)\s?\/\s?(\d)/g, `$1 ${words.slash} $2`);
  // Años en inglés por pares.
  if (lang === "en") {
    s = s.replace(/\b(1[1-9]\d\d|20[1-9]\d)\b(?![.,]\d)/g, (m) => englishYear(Number(m)) ?? m);
  }
  // Versiones e IP («2.5.1»): no son miles. Cada grupo con «punto».
  s = s.replace(/(?<![\d.,])\d+(?:\.\d+){2,}(?![\d.,])/g, (m) => {
    const groups = m.split(".");
    if (groups.slice(1).every((g) => g.length === 3)) return m;
    return groups.map((g) => readInteger(g, lang)).join(` ${words.point} `);
  });
  // El resto de cifras.
  s = s.replace(new RegExp(NUM, "g"), (m) => readNumber(m, lang));
  s = s.replace(/&/g, ` ${words.and} `);
  s = s.replace(/@/g, ` ${words.at} `);
  // Siglas.
  s = s.replace(/\b[A-ZÑ]{2,5}\b/g, (w) => (isSpelledAcronym(w) ? spell(w, lang) : w));
  // Lo que no es letra ni pausa se vuelve espacio.
  s = s.replace(/[–—]/g, ", ");
  s = s.replace(/\.{3}/g, "…");
  s = s.replace(/[^\p{L}\p{M}'’\s.,;:!?¿¡…"()-]/gu, " ");
  // Un paréntesis que se quedó vacío (una dirección web quitada, un teléfono leído).
  s = s.replace(/\(\s*\)/g, " ");
  // Ninguna palabra de verdad pasa de MAX_WORD_LETTERS letras; una tira
  // así no se puede pronunciar y, en inglés, su coste crece con el
  // cuadrado del largo (4.000 letras: segundos con el teléfono parado).
  s = s.replace(LONG_WORD, " ");
  s = s.replace(/\s+/g, " ").trim();
  // Los cambios de arriba van entre espacios; ninguno queda antes de una pausa.
  s = s.replace(/ ([.,;:!?…)])/g, "$1");
  return s;
}
