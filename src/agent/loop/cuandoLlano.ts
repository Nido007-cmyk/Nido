/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * cuandoLlano.ts: el cuándo dicho como se dice (auditoría del móvil,
 * 2026-12-29, RE-1, RE-3, RE-4, RE-6 y RE-7).
 *
 * El lector de recordatorios conoce «cada viernes», «a cada 8 horas» o «el 5
 * de enero», y no «los viernes», «de 8 em 8 horas» ni «de hoy en ocho»: con
 * eso guardaba un aviso de una sola vez, o para hoy, y contestaba «Listo».
 * Aquí se reescribe SOLO el trozo del cuándo por su forma conocida, antes de
 * leerlo. Es puro: la misma frase y la misma hora dan siempre lo mismo.
 */

type Lang = "es" | "en" | "pt";
const L = "(?<![\\p{L}\\d])";
const R = "(?![\\p{L}\\d])";

const p2 = (n: number): string => String(n).padStart(2, "0");
const DAYS: Record<Lang, string[]> = {
  es: ["domingo", "lunes", "martes", "mi[ée]rcoles", "jueves", "viernes", "s[áa]bado"],
  en: ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"],
  pt: ["domingo", "segunda", "ter[çc]a", "quarta", "quinta", "sexta", "s[áa]bado"],
};
const MONTHS: Record<Lang, string[]> = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};
const any = (l: Lang) => `(?:${DAYS[l].join("|")})`;
const dayOf = (l: Lang, word: string): number => DAYS[l].findIndex((d) => new RegExp(`^${d}`, "iu").test(word));

/** Una fecha con su año, como la lee el parser en cada idioma. */
export function spokenDate(d: Date, lang: Lang): string {
  const m = MONTHS[lang][d.getMonth()]!;
  if (lang === "en") return `on ${m} ${d.getDate()} ${d.getFullYear()}`;
  return lang === "pt" ? `no dia ${d.getDate()} de ${m} de ${d.getFullYear()}` : `el ${d.getDate()} de ${m} de ${d.getFullYear()}`;
}
const plus = (d: Date, days: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
/** El próximo día de la semana (hoy no cuenta). */
const nextDay = (now: Date, weekday: number): Date => plus(now, ((weekday - now.getDay() + 6) % 7) + 1);
const endOfMonth = (now: Date): Date => new Date(now.getFullYear(), now.getMonth() + 1, 0);
/** El n.º (1 a 4, o 5 = el último) de ese día de la semana en un mes. */
export function nthWeekday(year: number, month: number, weekday: number, nth: number): Date {
  if (nth >= 5) {
    const last = new Date(year, month + 1, 0);
    return plus(last, -((last.getDay() - weekday + 7) % 7));
  }
  const first = new Date(year, month, 1);
  return plus(first, ((weekday - first.getDay() + 7) % 7) + (nth - 1) * 7);
}

type Rule = [RegExp, (now: Date, m: RegExpExecArray) => string];
/** «Cada 2 semanas los lunes»: el ritmo ya está dicho y el día es solo cuál. */
const PACED_RE =
  /(?<!\p{L})(?:cada|every)\s+(?:\d+|dos|tres|cuatro|otra?|two|three|four|other|duas|quatro|second)\s+(?:semanas?|weeks?|meses|months?|mes)(?!\p{L})|(?<!\p{L})(?:cada\s+quincena|quincenalmente)(?!\p{L})/iu;
const re = (src: string) => new RegExp(`${L}${src}${R}`, "iu");

/** «los viernes», no «los viernes y sábados» (esa lista ya se lee) ni «todos los viernes». */
const NOT_LIST_ES = `(?!\\s*(?:,|y|e|o)\\s+(?:los\\s+)?${any("es")})`;
const NOT_LIST_EN = `(?!\\s*(?:,|and|or|to|through)\\s+(?:on\\s+)?${any("en")})`;
const NOT_LIST_PT = `(?!\\s*(?:,|e|ou|a)\\s+(?:[àa]s\\s+|aos\\s+|nas\\s+|nos\\s+)?${any("pt")})`;
const NOT_AFTER_LIST = (l: Lang) => `(?<!${any(l)}s?\\s*(?:,|y|e|and|,\\s*y)\\s*)`;
const NOT_EXCEPT = "(?<!(?:menos|excepto|salvo|except|but|menos\\s+a[os]|exceto|fora)\\s+)";

const QUARTER = "(?:un\\s+cuarto|cuarto|quince|15|diez|10|cinco|5|veinte|20|veinticinco|25)";
const MIN_ES: Record<string, number> = { cinco: 5, diez: 10, quince: 15, cuarto: 15, veinte: 20, veinticinco: 25, dez: 10, quinze: 15, vinte: 20 };
const HOUR_WORD: Record<string, number> = {
  una: 1, uma: 1, dos: 2, duas: 2, tres: 3, "três": 3, cuatro: 4, quatro: 4, cinco: 5, seis: 6, siete: 7, sete: 7, ocho: 8, oito: 8, nueve: 9, nove: 9, diez: 10, dez: 10, once: 11, onze: 11, doce: 12, doze: 12,
};
const HOURS_ANY = `(?:\\d{1,2}|${Object.keys(HOUR_WORD).join("|")})`;
const toHour = (w: string): number => (/^\d/.test(w) ? parseInt(w, 10) : (HOUR_WORD[w.toLowerCase()] ?? 0));
/** «un cuarto para las ocho» → «a las 7:45». */
function minutesTo(amount: string, hour: string, lead: string): string {
  const key = amount.toLowerCase().replace(/^un\s+/, "");
  const min = /^\d/.test(key) ? parseInt(key, 10) : (MIN_ES[key] ?? 0);
  const h = toHour(hour);
  if (!min || h < 1 || h > 24) return "";
  const before = h === 1 ? 12 : h - 1;
  return `${lead} ${before}:${p2(60 - min)}`;
}

const PT_FEIRA = "(?:segunda|ter[çc]a|quarta|quinta|sexta)-feira";
const CLOCK_12 = "(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|[ap]\\.\\s?m\\.?))";
/** «15h», «15 hs», «15 horas»: sin lo que cuenta detrás («24 horas de ayuno» no es una hora). */
const CLOCK_24 = "([01]?\\d|2[0-3])\\s*(?:h|hs|hrs|horas)(?!\\s+(?:de|del|do|da)\\s+(?!la\\s+|manh|tarde|noite|madrugada|\\p{L}+(?:ar|er|ir)(?!\\p{L})))";
/** Lo que puede venir detrás de una hora en portugués: «as 5 maçãs» no es una. */
const PT_AFTER_HOUR = "(?=\\s*(?:$|[.,;!?]|(?:d[aeo]|n[ao]|em|com|para|pr[ao]|que|hoje|amanh[ãa]|segunda|ter[cç]a|quarta|quinta|sexta|s[áa]bado|domingo)(?!\\p{L})|\\p{L}+(?:ar|er|ir)(?!\\p{L})))";
const PT_HOUR_WORD = "(?:uma|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)";
const dotless = (clock: string): string => clock.replace(/\.\s?/g, "");
/**
 * La hora como se escribe deprisa: pegada al día («viernes 10am», «sexta 15h») o sin
 * el acento («sexta as dez»). El calendario no la leía y apuntaba la cita a las 9.
 */
const HOUR_RULES: Rule[] = [
  [re("(segunda|ter[çc]a|quarta|quinta|sexta)\\s+feira"), (_n, m) => `${m[1]}-feira`],
  [re(`(ma[ñn]ana|hoy|${any("es")}|\\d{1,2}\\s+de\\s+(?:${MONTHS.es.join("|")}))\\s+${CLOCK_12}`), (_n, m) => `${m[1]} a las ${dotless(m[2]!)}`],
  [re(`(tomorrow|today|tonight|${any("en")}|(?:${MONTHS.en.join("|")}|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?)\\s+${CLOCK_12}`), (_n, m) => `${m[1]} at ${dotless(m[2]!)}`],
  [re(`(ma[ñn]ana|hoy|${any("es")}|\\d{1,2}\\s+de\\s+(?:${MONTHS.es.join("|")}))\\s+${CLOCK_24}`), (_n, m) => `${m[1]} a las ${m[2]}:00`],
  [re(`(amanh[ãa]|hoje|${PT_FEIRA}|${any("pt")}|\\d{1,2}\\s+de\\s+(?:${MONTHS.pt.join("|")}))\\s+${CLOCK_24}`), (_n, m) => `${m[1]} às ${m[2]}:00`],
  [re(`[àa]s\\s+(${PT_HOUR_WORD}|\\d{1,2})\\s+e\\s+(vinte\\s+e\\s+cinco|quinze|dez|vinte|cinco)${PT_AFTER_HOUR}`), (_n, m) => `às ${toHour(m[1]!)}:${p2(/cinco$/i.test(m[2]!) && /^vinte/i.test(m[2]!) ? 25 : MIN_ES[m[2]!.toLowerCase()]!)}`],
  [re(`(?<!para\\s+)as\\s+(${PT_HOUR_WORD}(?:\\s+e\\s+meia)?|\\d{1,2}(?::\\d{2}|\\s*h(?:oras?|s)?)?)${PT_AFTER_HOUR}`), (_n, m) => `às ${m[1]}`],
];

/** RE-1: el plural del día ya dice que se repite. */
const PLURAL_DAY_RULES: Rule[] = [
  [re(`${NOT_EXCEPT}(?<!todos\\s+)${NOT_AFTER_LIST("es")}los\\s+(${any("es")})s?${NOT_LIST_ES}(?!\\s+\\d)`), (_n, m) => `cada ${m[1]}`],
  [re(`${NOT_EXCEPT}(?<!(?:every|on|next|this|and|,)\\s*)(${any("en")})s${NOT_LIST_EN}`), (_n, m) => `every ${m[1]}`],
  [re(`${NOT_EXCEPT}(?<!tod[ao]s\\s+)${NOT_AFTER_LIST("pt")}(?:[àa]s|nas)\\s+(segunda|ter[çc]a|quarta|quinta|sexta)s(?:-?\\s*feiras?)?${NOT_LIST_PT}`), (_n, m) => `toda ${m[1]}`],
  [re(`${NOT_EXCEPT}(?<!tod[ao]s\\s+)${NOT_AFTER_LIST("pt")}(?:aos|nos)\\s+(s[áa]bado|domingo)s${NOT_LIST_PT}`), (_n, m) => `todo ${m[1]}`],
];
/** Las fiestas y el fin de semana son la fecha solo si no hay otra: «planear el fin de semana mañana a las 9». */
const LOOSE_DATE_RULES: Rule[] = [
  [re("(?:en\\s+|para\\s+)?(?:el|este)\\s+fin\\s+de\\s+semana(?!\\s+(?:que\\s+viene|pr[óo]ximo|pasado))"), (n) => spokenDate(weekend(n), "es")],
  [re("(?:(?:on|over)\\s+)?(?:this|the)\\s+weekend"), (n) => spokenDate(weekend(n), "en")],
  [re("(?:no|neste|nesse)\\s+(?:fim|final)\\s+de\\s+semana"), (n) => spokenDate(weekend(n), "pt")],
  [re("(?:en|para|el\\s+d[ií]a\\s+de|por)\\s+(?:la\\s+)?navidad(?:es)?"), (n) => fixed(n, 11, 25, "es")],
  [re("(?:en|para|la)\\s+(?:la\\s+)?nochebuena"), (n) => fixed(n, 11, 24, "es")],
  [re("(?:en|para|la)\\s+(?:la\\s+)?(?:nochevieja|noche\\s+vieja|fin\\s+de\\s+a[ñn]o)"), (n) => fixed(n, 11, 31, "es")],
  [re("(?:en|para)\\s+(?:el\\s+)?a[ñn]o\\s+nuevo"), (n) => fixed(n, 0, 1, "es")],
  [re("(?:on|at)\\s+christmas\\s+eve"), (n) => fixed(n, 11, 24, "en")],
  [re("(?:on|at|for)\\s+christmas(?:\\s+day)?"), (n) => fixed(n, 11, 25, "en")],
  [re("(?:on\\s+)?new\\s+year'?s?\\s+eve"), (n) => fixed(n, 11, 31, "en")],
  [re("(?:on\\s+)?new\\s+year'?s(?:\\s+day)?"), (n) => fixed(n, 0, 1, "en")],
  [re("(?:no|para\\s+o)\\s+natal"), (n) => fixed(n, 11, 25, "pt")],
  [re("(?:no|para\\s+o)\\s+ano\\s+novo"), (n) => fixed(n, 0, 1, "pt")],
];
const RULES: Rule[] = [
  [re("(?:(?:todos\\s+)?los|cada)\\s+fin(?:es)?\\s+de\\s+semana"), () => "cada sábado y domingo"],
  [re("(?:(?:on|every)\\s+)?weekends|every\\s+weekend"), () => "every saturday and sunday"],
  [re("(?:(?:todos\\s+)?os|nos|aos|todo)\\s+(?:fins|fim|finais)\\s+de\\s+semana"), () => "todo sábado e domingo"],
  [re("(?:cada|todas\\s+las)\\s+navidad(?:es)?"), () => "cada año el 25 de diciembre"],
  [re("(?:cada|todos\\s+los)\\s+a[ñn]os?\\s+nuevos?"), () => "cada año el 1 de enero"],
  [re("every\\s+christmas(?:\\s+day)?"), () => "every year on december 25"],
  [re("every\\s+new\\s+year'?s?(?:\\s+day)?"), () => "every year on january 1"],
  [re("todo\\s+natal"), () => "todo ano em 25 de dezembro"],
  [re("nightly"), () => "every night"],
  [re("por\\s+las\\s+noches"), () => "cada noche"],
  [re("por\\s+las\\s+ma[ñn]anas"), () => "cada mañana"],
  [re("[àa]s\\s+noites|todas\\s+[àa]s\\s+noites"), () => "toda noite"],
  // «Diario» suelto: no «mi diario», «el diario» ni «a diario» (que ya se lee).
  [re("(?<!(?:a|el|mi|un|tu|su|del|de|uso|meu|o|um|no)\\s+)diario(?=\\s*(?:$|[.,;]|(?:a\\s+las?|por\\s+la|[àa]s?)\\s|(?!de\\s)\\p{L}+(?:ar|er|ir)(?!\\p{L})))"), () => "todos los días"],

  // ── RE-3: «de 8 em 8 horas», «de 8 en 8 horas». ──
  [new RegExp(`${L}de\\s+(\\d{1,2}|oito|seis|doze|quatro|ocho|doce|cuatro)\\s+e[mn]\\s+\\1\\s+(horas?|dias?|d[ií]as?|semanas?)${R}`, "iu"), (_n, m) => `cada ${m[1]} ${m[2]}`],
  // RE-6: las horas que son días enteros.
  [re("(?:a\\s+)?cada\\s+(48|72|96)\\s+horas"), (_n, m) => `cada ${Number(m[1]) / 24} días`],
  [re("every\\s+(48|72|96)\\s+hours"), (_n, m) => `every ${Number(m[1]) / 24} days`],

  // ── RE-4: contar semanas desde un día. ──
  [re("(?:de\\s+)?hoy\\s+en\\s+(ocho|quince)(?:\\s+d[ií]as)?"), (n, m) => spokenDate(plus(n, /ocho/i.test(m[1]!) ? 7 : 14), "es")],
  [re(`(?:el\\s+)?(?:pr[óo]ximo\\s+)?(${any("es")})\\s+en\\s+(ocho|quince)(?:\\s+d[ií]as)?`), (n, m) => spokenDate(plus(nextDay(n, dayOf("es", m[1]!)), /ocho/i.test(m[2]!) ? 7 : 14), "es")],
  [re("(?:(a|one|two|three|four|1|2|3|4)\\s+weeks?\\s+from\\s+(today|now|tomorrow))"), (n, m) => spokenDate(plus(n, weeks(m[1]!) * 7 + (/tomorrow/i.test(m[2]!) ? 1 : 0)), "en")],
  [re("(?:(today|tomorrow)\\s+week)"), (n, m) => spokenDate(plus(n, /tomorrow/i.test(m[1]!) ? 8 : 7), "en")],
  [re(`(?:(a|one|two|three|1|2|3)\\s+weeks?\\s+from\\s+(?:this\\s+|next\\s+)?(${any("en")}))`), (n, m) => spokenDate(plus(nextDay(n, dayOf("en", m[2]!)), weeks(m[1]!) * 7), "en")],
  [re("de\\s+hoje\\s+a\\s+(oito|quinze)(?:\\s+dias)?"), (n, m) => spokenDate(plus(n, /oito/i.test(m[1]!) ? 7 : 14), "pt")],

  // ── RE-6 y RE-7: el n.º día de este mes, y el final del mes. ──
  [re(`(?:el\\s+)?[úu]ltimo\\s+(${any("es")})\\s+(?:del|de\\s+este)\\s+mes`), (n, m) => spokenDate(lastWeekday(n, dayOf("es", m[1]!)), "es")],
  [re(`(?:on\\s+)?(?:the\\s+)?last\\s+(${any("en")})\\s+of\\s+(?:the|this)\\s+month`), (n, m) => spokenDate(lastWeekday(n, dayOf("en", m[1]!)), "en")],
  [re(`(?:na\\s+|no\\s+|a\\s+|o\\s+)?[úu]ltim[ao]\\s+(${any("pt")})(?:-feira)?\\s+(?:do|deste)\\s+m[êe]s`), (n, m) => spokenDate(lastWeekday(n, dayOf("pt", m[1]!)), "pt")],
  [re("(?:el\\s+)?[úu]ltimo\\s+d[ií]a\\s+(?:del|de\\s+este)\\s+mes|(?:a|para|en)\\s+fin(?:es)?\\s+de(?:l)?\\s+mes|(?:al|el)\\s+final\\s+del\\s+mes"), (n) => spokenDate(endOfMonth(n), "es")],
  [re("(?:on\\s+)?(?:the\\s+)?last\\s+day\\s+of\\s+(?:the|this)\\s+month|(?:at\\s+)?(?:the\\s+)?end\\s+of\\s+(?:the|this)\\s+month"), (n) => spokenDate(endOfMonth(n), "en")],
  [re("(?:no\\s+)?[úu]ltimo\\s+dia\\s+(?:do|deste)\\s+m[êe]s|no\\s+(?:fim|final)\\s+do\\s+m[êe]s"), (n) => spokenDate(endOfMonth(n), "pt")],

  // ── RE-7: horas y días corrientes. ──
  // «A las 8 y 8»: por la mañana y por la noche.
  [re("(a\\s+las|[àa]s)\\s+(\\d{1,2})\\s+[ye]\\s+\\2(?!\\s*(?::|h\\b|am|pm))"), (_n, m) => `${m[1]} ${m[2]} am ${/a\s/i.test(m[1]!) ? "y" : "e"} ${m[1]} ${m[2]} pm`],
  // «A las 8 y 20» son las 8:20: se guardaba a las 8:00 con «y 20» en el título.
  [re("(a\\s+las?|[àa]s?)\\s+(\\d{1,2})\\s+[ye]\\s+([0-5]\\d|5|cinco|diez|dez|veinte|vinte|veinticinco)(?:\\s+minutos)?(?!\\s*(?::|h\\b))"), (_n, m) => `${m[1]} ${m[2]}:${/^\d/.test(m[3]!) ? p2(Number(m[3])) : p2(MIN_ES[m[3]!.toLowerCase()] ?? 0)}`],
  ...HOUR_RULES,
  [re("(en|dentro\\s+de)\\s+(?:una\\s+)?hora\\s+y\\s+media"), (_n, m) => `${m[1]} 90 minutos`],
  [re("in\\s+(?:an\\s+hour\\s+and\\s+a\\s+half|one\\s+and\\s+a\\s+half\\s+hours)"), () => "in 90 minutes"],
  [re("(?:em|daqui\\s+a)\\s+(?:uma\\s+)?hora\\s+e\\s+meia"), () => "em 90 minutos"],
  [re("(en|dentro\\s+de)\\s+un\\s+par\\s+de\\s+(horas|minutos|d[ií]as|semanas)"), (_n, m) => `${m[1]} 2 ${m[2]}`],
  [re("in\\s+a\\s+couple\\s+(?:of\\s+)?(hours|minutes|days|weeks)"), (_n, m) => `in 2 ${m[1]}`],
  [re("(?:em|daqui\\s+a)\\s+um\\s+par\\s+de\\s+(horas|minutos|dias|semanas)"), (_n, m) => `em 2 ${m[1]}`],
  [re(`(?:a\\s+|al?\\s+)?(${QUARTER})\\s+(?:minutos\\s+)?para\\s+las?\\s+(${HOURS_ANY})`), (_n, m) => minutesTo(m[1]!, m[2]!, "a las")],
  [re(`(?:[àa]s?\\s+)?(quinze|15|dez|10|cinco|5|vinte|20)\\s+(?:minutos\\s+)?para\\s+(?:as|a)\\s+(${HOURS_ANY})`), (_n, m) => minutesTo(m[1]!, m[2]!, "às")],
  [re("(?<!(?<!\\p{L})(?:na|a|da|toda)\\s+)semana\\s+que\\s+vem"), () => "na semana que vem"],
  // RE-9: el año de dos cifras se quedaba en el título («del 27 cita con el dentista»).
  [re(`(\\d{1,2}\\s+de\\s+(?:${MONTHS.es.join("|")}|${MONTHS.pt.join("|")}))\\s+del?\\s+(2[6-9]|3\\d)(?!\\s*(?:de\\s|:|h))`), (_n, m) => `${m[1]} de 20${m[2]}`],
  // «Los 14 de febrero»: cada año.
  [re(`(?:todos\\s+)?(?:los|os)\\s+(\\d{1,2}\\s+de\\s+(?:${MONTHS.es.join("|")}|${MONTHS.pt.join("|")}))(?!\\s+de\\s+\\d)`), (_n, m) => `cada año el ${m[1]}`],
];

function weeks(w: string): number {
  return ({ a: 1, one: 1, two: 2, three: 3, four: 4 } as Record<string, number>)[w.toLowerCase()] ?? (parseInt(w, 10) || 1);
}
/** El sábado; si ya es fin de semana, hoy mismo no: el día que queda, o el sábado que viene. */
function weekend(now: Date): Date {
  return now.getDay() === 6 ? plus(now, 1) : nextDay(now, 6);
}
function lastWeekday(now: Date, weekday: number): Date {
  const here = nthWeekday(now.getFullYear(), now.getMonth(), weekday, 5);
  return here.getTime() < plus(now, 0).getTime() ? nthWeekday(now.getFullYear(), now.getMonth() + 1, weekday, 5) : here;
}
function fixed(now: Date, month: number, day: number, lang: Lang): string {
  const here = new Date(now.getFullYear(), month, day);
  return spokenDate(here.getTime() < plus(now, 0).getTime() ? new Date(now.getFullYear() + 1, month, day) : here, lang);
}

/** Solo se toca lo que pide un aviso: en otra frase, «los viernes» se queda como está. */
const ASKS_RE =
  /(?<!\p{L})(?:recu[ée]rd|recordar|recordatorio|av[íi]s|alarma|despi[ée]rt|acu[ée]rd|acordar|olvid|remind|reminder|alarm|wake|let\s+me\s+know|forget|lembr|lembrete|alarme|acord|esque[çc])/iu;

/** Ya dice qué día es, de una sola vez: «mañana a las 9», no «a partir de mañana» ni «por la mañana». */
const ONE_DAY_RE =
  /(?<!\p{L})(?<!(?:la|una|partir\s+de|desde|cada|from|starting|beginning|partir\s+d[eao])\s+)(?:ma[ñn]ana|hoy|tomorrow|today|amanh[ãa]|hoje)(?!\p{L})/iu;
const NAMED_DATE_RE = new RegExp(`${L}(?:${any("es")}|${any("en")}|${any("pt")}|\\d{1,2}\\s+de\\s+\\p{L}{4,}|(?:${MONTHS.en.join("|")})\\s+\\d)`, "iu");
const QUOTED_RE = /[«"“][^»"”]*[»"”]/u;

/** Solo la hora, para el calendario: el resto del «cuándo» ya lo lee él. */
export function plainHour(text: string, now: Date = new Date()): string {
  return text.length > 600 || QUOTED_RE.test(text) ? text : HOUR_RULES.reduce((out, rule) => applyRule(rule, out, now), text);
}

function applyRule([rule, to]: Rule, text: string, now: Date): string {
  const m = rule.exec(text);
  const by = m ? to(now, m) : "";
  return m && by ? `${text.slice(0, m.index)}${by}${text.slice(m.index + m[0].length)}` : text;
}

/** La misma petición con el cuándo dicho de la forma que el lector conoce. */
export function plainWhen(text: string, now: Date = new Date()): string {
  if (!text || text.length > 600 || !ASKS_RE.test(text)) return text;
  // Lo que va entre comillas es lo que hay que recordar, no cuándo.
  if (QUOTED_RE.test(text)) return text;
  let out = text;
  const oneDay = ONE_DAY_RE.test(text);
  const rules = [
    ...(oneDay || PACED_RE.test(text) ? [] : PLURAL_DAY_RULES),
    ...RULES,
    ...(oneDay || NAMED_DATE_RE.test(text) ? [] : LOOSE_DATE_RULES),
  ];
  for (const rule of rules) out = applyRule(rule, out, now);
  return out;
}
