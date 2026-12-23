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
    // Clase H (PREP-VOZ): unidades que la tabla no tenía y llegaban
    // como letras sueltas al motor («uno g», «diez UI», «sesenta lpm»).
    g: ["gramo", "gramos"], L: ["litro", "litros"], m: ["metro", "metros"], h: ["hora", "horas"],
    UI: ["unidad internacional", "unidades internacionales"], IU: ["unidad internacional", "unidades internacionales"],
    mcg: ["microgramo", "microgramos"], mmHg: ["milímetro de mercurio", "milímetros de mercurio"],
    lpm: ["latido por minuto", "latidos por minuto"], ppm: ["parte por millón", "partes por millón"],
    min: ["minuto", "minutos"],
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
  },
  pt: {
    km: ["quilômetro", "quilômetros"], kg: ["quilo", "quilos"], mg: ["miligrama", "miligramas"],
    ml: ["mililitro", "mililitros"], cm: ["centímetro", "centímetros"], mm: ["milímetro", "milímetros"],
    "°C": ["grau Celsius", "graus Celsius"], "°F": ["grau Fahrenheit", "graus Fahrenheit"],
    "°": ["grau", "graus"], "€": ["euro", "euros"], "R$": ["real", "reais"], "US$": ["dólar", "dólares"],
    $: ["dólar", "dólares"],
    // Classe H (PREP-VOZ): unidades que a tabela não tinha e chegavam como letras soltas.
    g: ["grama", "gramas"], L: ["litro", "litros"], m: ["metro", "metros"], h: ["hora", "horas"],
    UI: ["unidade internacional", "unidades internacionais"], IU: ["unidade internacional", "unidades internacionais"],
    mcg: ["micrograma", "microgramas"], mmHg: ["milímetro de mercúrio", "milímetros de mercúrio"],
    lpm: ["batimento por minuto", "batimentos por minuto"], ppm: ["parte por milhão", "partes por milhão"],
    min: ["minuto", "minutos"],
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

/** Lee un número escrito con su separador de miles y decimales. */
function readNumber(raw: string, lang: KokoroLang): string {
  const words = WORDS[lang];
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
  // no entra en esta rama: es el decimal 0,5. Sin la guarda, la
  // forma estándar de escribir las dosis por debajo de la unidad
  // (0,125 / 0,250 / 0,500 mg) se leía ×1000: «quinientos
  // miligramos» por medio miligramo. La guarda mira el primer
  // dígito, no «0» seguido de separador: «00,500» (SP3-VOZ-N1)
  // también es decimal, no quinientos.
  if (/^\d{1,3}([.,]\d{3})+$/.test(raw) && !/^0/.test(raw)) {
    const sep = raw.match(/[.,]/)![0];
    // «3,500» en inglés y en México son miles; «3.500» en español y portugués también.
    const n = Number(raw.split(sep).join(""));
    if (raw.split(sep).length > 2 || lang === "en" || sep === "." || lang === "es") return cardinal(n, lang);
  }
  const dec = raw.match(/^(\d+)([.,])(\d+)$/);
  if (dec) {
    const [, int, sep, frac] = dec;
    const sepWord = sep === "." ? words.point : words.comma;
    // La parte entera con ceros a la izquierda («00,500») se lee por
    // su valor: readInteger la deletrearía («cero cero coma…»).
    const intWords = int.length > 1 && int.startsWith("0") ? cardinal(Number(int), lang) : readInteger(int, lang);
    return `${intWords} ${sepWord} ${readFraction(frac, lang)}`;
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

const MONTHS: Record<KokoroLang, string[]> = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};

/**
 * Una fecha en palabras (clase F de PREP-VOZ). En es/pt, día/mes/año
 * como se escribe en Europa y América Latina; en en, mes/día como
 * está escrito. El año va como cardinal en es/pt y por pares en en.
 */
function readDate(day: number, month: number, year: number, lang: KokoroLang): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const name = MONTHS[lang][month - 1];
  if (lang === "en") return `${name} ${ordinal(day, "en")}, ${englishYear(year) ?? cardinal(year, "en")}`;
  return `${cardinal(day, lang)} de ${name} de ${cardinal(year, lang)}`;
}

/** Fracciones comunes con nombre propio (clase E de PREP-VOZ). */
const NAMED_FRACTIONS: Record<KokoroLang, Record<string, string>> = {
  es: { "1/2": "medio", "1/4": "un cuarto", "3/4": "tres cuartos", "2/3": "dos tercios" },
  en: { "1/2": "one half", "1/4": "one quarter", "3/4": "three quarters", "2/3": "two thirds" },
  pt: { "1/2": "meio", "1/4": "um quarto", "3/4": "três quartos", "2/3": "dois terços" },
};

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
 * Pasa a palabras todo lo que no lo es. Devuelve texto con letras,
 * espacios y la puntuación que marca las pausas.
 */
export function normalizeForKokoro(text: string, lang: KokoroLang): string {
  let s = text;
  for (const [re, w] of ABBREVIATIONS[lang]) s = s.replace(re, w);
  const words = WORDS[lang];

  // Fechas antes que la barra y que los teléfonos con guiones
  // (clase F): «10/05/2026» no es una división y «2026-05-10» no
  // es un teléfono. Sin esta pasada, ninguna fecha se leía bien.
  s = s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y: string, mo: string, d: string) =>
    readDate(Number(d), Number(mo), Number(y), lang) ?? m,
  );
  s = s.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (m, a: string, b: string, y: string) =>
    (lang === "en" ? readDate(Number(b), Number(a), Number(y), lang) : readDate(Number(a), Number(b), Number(y), lang)) ?? m,
  );
  // El signo menos se resuelve ANTES de la pasada de unidades
  // (clase G): si la unidad se lee primero, el «-» queda como
  // puntuación suelta y «menos» nunca se produce («-5 °C» se oía
  // «- cinco grados centígrados»).
  s = s.replace(/(^|[\s(])[-−](\d)/g, `$1${words.minus} $2`);
  // Rangos antes que unidades (clase D): la pasada de unidades se
  // comía el extremo derecho con su unidad y el guion llegaba
  // literal al motor («5-10 mg» → «cinco- diez miligramos»). Una
  // cadena de tres o más cifras con guiones NO es un rango
  // («1-0-1», el esquema de tomas; los teléfonos): se deja entera.
  // El primer extremo empieza donde empieza el número, como en las
  // unidades: buscado desde cada cifra, 4.000 seguidas paraban la
  // pantalla 160 ms en Hermes.
  s = s.replace(/(?<!\d)(?<!\d[.,])(\d[\d.,]*\d|\d)\s?-\s?(\d[\d.,]*\d|\d)/g, (m, a: string, b: string, offset: number, whole: string) => {
    const before = whole.slice(0, offset);
    const after = whole.slice(offset + m.length);
    if (/\d\s?-\s?$/.test(before) || /^\s?-\s?\d/.test(after)) return m;
    return `${a} ${lang === "en" ? "to" : "a"} ${b}`;
  });
  // La pareja de tensión arterial antes que la barra (clase E):
  // dos cifras de 2–3 dígitos se leen como pareja clínica, sin la
  // palabra de división («120/80» no es «ciento veinte entre
  // ochenta»). En en la pareja SÍ lleva «over», como hoy.
  s = s.replace(/\b(\d{2,3})\/(\d{2,3})\b(\s?mmHg)?/g, (_m, a: string, b: string, hg: string | undefined) => {
    const pair =
      lang === "en"
        ? `${cardinal(Number(a), lang)} over ${cardinal(Number(b), lang)}`
        : lang === "pt"
          ? `${cardinal(Number(a), lang)} por ${cardinal(Number(b), lang)}`
          : `${cardinal(Number(a), lang)}, ${cardinal(Number(b), lang)}`;
    return hg ? ` ${pair} ${UNITS[lang].mmHg[1]} ` : pair;
  });
  // Fracciones con nombre propio antes que la barra (clase E):
  // «1/2 comprimido» es «medio comprimido», no una división.
  s = s.replace(/\b(1\/2|1\/4|3\/4|2\/3)\b/g, (m) => NAMED_FRACTIONS[lang][m]);
  // Unidades compuestas con barra antes que la barra y que las
  // unidades simples (clase H): «10 mg/kg» es «diez miligramos
  // por kilo»; sin esta pasada la barra desaparecía y la segunda
  // unidad quedaba suelta («miligramos kg»).
  const PER: Record<KokoroLang, Record<string, string>> = {
    es: { kg: "por kilo", ml: "por mililitro", g: "por gramo", mg: "por miligramo", "24h": "al día" },
    en: { kg: "per kilogram", ml: "per milliliter", g: "per gram", mg: "per milligram", "24h": "per day" },
    pt: { kg: "por quilo", ml: "por mililitro", g: "por grama", mg: "por miligrama", "24h": "por dia" },
  };
  s = s.replace(/(?<![\d.,])(\d[\d.,]*\d|\d)\s?(mg|ml|kg|mcg|g)\/(kg|ml|g|mg|24\s?h)(?![\p{L}\d])/gu, (_m, amount: string, num: string, den: string) => {
    const denKey = den.replace(/\s/g, "") === "24h" ? "24h" : den;
    return ` ${readNumber(amount, lang)} ${unitWord(num, amount, lang)} ${PER[lang][denKey]} `;
  });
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
  // N-3 (VERIF-N-CLAUDE): en español, la forma «d,ddd» (grupo
  // inicial 1–9) ante una unidad de dosis se DELETREA («1,250 mg»
  // → «uno coma dos cinco cero»): la coma de tres dígitos es miles
  // en la convención asentada del código y decimal en la
  // peninsular, y el deletreo suena igual en las dos, así que
  // nadie oye una dosis mil veces mayor. Con punto («1.250 mg»)
  // la lectura de miles es correcta en las dos convenciones y no
  // se toca; sin unidad de dosis, tampoco.
  const DOSE_UNITS = new Set(["mg", "ml", "g", "mcg", "UI"]);
  s = s.replace(/(?<![\d.,])(\d[\d.,]*\d|\d)\s?(°C|°F|°|mmHg|mcg|lpm|ppm|km|kg|mg|ml|cm|mm|UI|IU|min|g|L|m|h|€)(?![\p{L}])/gu, (_m, amount: string, unit: string) => {
    if (lang === "es" && DOSE_UNITS.has(unit)) {
      const n3 = amount.match(/^([1-9]),(\d{3})$/);
      if (n3) return ` ${digitByDigit(n3[1], lang)} ${words.comma} ${digitByDigit(n3[2], lang)} ${unitWord(unit, amount, lang)} `;
    }
    return ` ${readNumber(amount, lang)} ${unitWord(unit, amount, lang)} `;
  });
  s = s.replace(/(?<![\d.,])(\d[\d.,]*\d|\d)\s?%/g, (_m, amount: string) => ` ${readNumber(amount, lang)} ${words.percent} `);
  // Horas: 10:30, 7:05. En inglés, «3:45 pm» o «7 a.m.»: las letras se
  // deletrean («pee em»), no se leen como la palabra «pm».
  if (lang === "en") {
    s = s.replace(/(\d)\s?([ap])\.?\s?m\.?(?=[\s,;:!?)]|$)/gi, (_m, d: string, ap: string) =>
      `${d} ${ap.toLowerCase() === "a" ? "ay" : "pee"} em`,
    );
  }
  s = s.replace(/\b([01]?\d|2[0-4]):([0-5]\d)\b/g, (_m, h: string, m: string) => readTime(h, m, lang));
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
