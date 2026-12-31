/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * reminderMulti.ts — una petición que pide varios avisos (X-03 y X-07 de
 * la auditoría de las dos NIDO, 2026-12-21). El fichero es el MISMO en el
 * móvil y en la PC.
 *
 * Antes «recuérdame tomar la pastilla a las 8 y a las 20» guardaba solo
 * el de las 8 y contestaba «Listo»: la segunda toma se perdía sin decir
 * nada. Lo mismo con «los lunes y miércoles», «de lunes a viernes» y
 * «todos los días durante 7 días». Aquí la frase se reescribe en tantas
 * frases sencillas como avisos pide, y cada una pasa por el extractor de
 * siempre (extractReminderAction): no hay un segundo parser de fechas.
 *
 * Puro. Devuelve null cuando la frase pide un solo aviso, y entonces el
 * camino es el de siempre.
 */
import { extractReminderAction, parseReminderDateTime, type ReminderAction } from "./actionRouter";
import { nthWeekday, plainWhen } from "./cuandoLlano";
import { plainBefore, splitDoses } from "./antesYDosis";
import { cachedRe } from "../../utils/cachedRe";

type Lang = "es" | "en" | "pt";

/** Más avisos que estos no se crean de una vez. */
export const MAX_REMINDERS_PER_REQUEST = 62;

const ES_DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const EN_DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const PT_DAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

const DAY: Record<Lang, string> = {
  es: "lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bados?|domingos?",
  en: "mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?",
  pt: "segundas?(?:-feiras?)?|ter[çc]as?(?:-feiras?)?|quartas?(?:-feiras?)?|quintas?(?:-feiras?)?|sextas?(?:-feiras?)?|s[áa]bados?|domingos?",
};

function dayIndex(lang: Lang, word: string): number {
  const f = (w: string) => w.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const head = f(word).slice(0, 3);
  return (lang === "es" ? ES_DAYS : lang === "en" ? EN_DAYS : PT_DAYS).findIndex((d) => f(d).startsWith(head));
}

interface DayPlan {
  start: number;
  end: number;
  days: number[];
  weekly: boolean;
  lang: Lang;
}

const L = "(?<![\\p{L}\\d])";
const R = "(?![\\p{L}\\d])";

const WORKDAYS: Array<[Lang, RegExp]> = [
  ["es", new RegExp(`${L}(?:entre\\s+semana|los\\s+d[ií]as\\s+(?:h[áa]biles|laborables|de\\s+semana))${R}`, "iu")],
  ["en", new RegExp(`${L}(?:on\\s+|every\\s+)?weekdays?${R}`, "iu")],
  ["pt", new RegExp(`${L}(?:n?os\\s+|em\\s+)?dias\\s+[úu]teis${R}`, "iu")],
];
const RANGE: Array<[Lang, RegExp]> = [
  ["es", new RegExp(`${L}(?:cada\\s+semana\\s+)?(?:de\\s+)?(${DAY.es})\\s+a\\s+(${DAY.es})${R}`, "iu")],
  ["en", new RegExp(`${L}(?:from\\s+|every\\s+|on\\s+)?(${DAY.en})\\s+(?:to|through|thru|till|until)\\s+(${DAY.en})${R}`, "iu")],
  ["pt", new RegExp(`${L}(?:de\\s+)?(${DAY.pt})\\s+(?:a|at[ée])\\s+(${DAY.pt})${R}`, "iu")],
];
const LIST: Array<[Lang, RegExp]> = [
  ["es", new RegExp(`${L}((?:todos\\s+los|cada|los|el)\\s+)?(?:${DAY.es})(?:\\s*,\\s*(?:(?:los|el|cada)\\s+)?(?:${DAY.es}))*\\s*,?\\s+y\\s+(?:(?:los|el|cada)\\s+)?(?:${DAY.es})${R}`, "iu")],
  ["en", new RegExp(`${L}((?:every|on|each)\\s+)?(?:${DAY.en})(?:\\s*,\\s*(?:(?:on|every)\\s+)?(?:${DAY.en}))*\\s*,?\\s+and\\s+(?:(?:on|every)\\s+)?(?:${DAY.en})${R}`, "iu")],
  ["pt", new RegExp(`${L}((?:todas?\\s+as|todos?\\s+os|toda|todo|cada|às|as|nas|na|nos|no|os)\\s+)?(?:${DAY.pt})(?:\\s*,\\s*(?:(?:às|as|nas|na|nos|no|os|toda|todo)\\s+)?(?:${DAY.pt}))*\\s*,?\\s+e\\s+(?:(?:às|as|nas|na|nos|no|os|toda|todo)\\s+)?(?:${DAY.pt})${R}`, "iu")],
];

function findDays(text: string): DayPlan | null {
  for (const [lang, re] of WORKDAYS) {
    const m = re.exec(text);
    if (m) return { start: m.index, end: m.index + m[0].length, days: [1, 2, 3, 4, 5], weekly: true, lang };
  }
  for (const [lang, re] of RANGE) {
    const m = re.exec(text);
    if (!m) continue;
    const a = dayIndex(lang, m[1]!);
    const b = dayIndex(lang, m[2]!);
    if (a < 0 || b < 0 || a === b) continue;
    const days: number[] = [];
    for (let d = a; ; d = (d + 1) % 7) {
      days.push(d);
      if (d === b) break;
    }
    return { start: m.index, end: m.index + m[0].length, days, weekly: true, lang };
  }
  for (const [lang, re] of LIST) {
    const m = re.exec(text);
    if (!m) continue;
    const words = [...m[0].matchAll(cachedRe(`${L}(${DAY[lang]})${R}`, "giu"))].map((x) => x[1]!);
    const days = [...new Set(words.map((w) => dayIndex(lang, w)))].filter((d) => d >= 0);
    if (days.length < 2) continue;
    // «los lunes y miércoles», «mondays and wednesdays», «às segundas e
    // quartas» se repiten; «el lunes y el miércoles» es una vez cada uno.
    const weekly =
      lang === "es"
        ? /(?:^|\s)(?:los|cada)\s/iu.test(` ${m[0]}`)
        : lang === "en"
          ? /(?:every|each)\s/iu.test(m[0]) || words.every((w) => /days$/iu.test(w))
          : /(?:tod[ao]s?|cada)\s/iu.test(m[0]) || words.some((w) => /as$|feiras$/iu.test(w));
    return { start: m.index, end: m.index + m[0].length, days, weekly, lang };
  }
  return null;
}

/** La frase sencilla de un día: «cada lunes», «on monday», «na segunda». */
function dayPhrase(lang: Lang, day: number, weekly: boolean): string {
  if (lang === "es") return `${weekly ? "cada" : "el"} ${ES_DAYS[day]}`;
  if (lang === "en") return `${weekly ? "every" : "on"} ${EN_DAYS[day]}`;
  const masc = day === 0 || day === 6;
  return `${weekly ? (masc ? "todo" : "toda") : masc ? "no" : "na"} ${PT_DAYS[day]}`;
}

const CLOCK =
  "(?:\\d{1,2}(?::\\d{2}|\\s?h\\s?\\d{2}|\\s?h(?!\\p{L}))?|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|uma|duas|tr[êe]s|quatro|sete|oito|nove|dez|onze|doze|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
const HALF = "(?:\\s*(?:am|pm|a\\.\\s?m\\.|p\\.\\s?m\\.)(?!\\p{L}))?";
const PART =
  "(?:\\s+(?:y\\s+(?:media|cuarto)|menos\\s+cuarto|e\\s+meia))?(?:\\s+(?:de|por|en)\\s+la\\s+(?:ma[ñn]ana|tarde|noche|madrugada)|\\s+d[ae]\\s+(?:manh[ãa]|tarde|noite|madrugada)|\\s+in\\s+the\\s+(?:morning|afternoon|evening)|\\s+at\\s+night)?";
const AT: Record<Lang, string> = { es: "a\\s+las?", en: "at", pt: "[àa]s?" };
const AND: Record<Lang, string> = { es: "y(?:\\s+(?:despu[ée]s|luego|otra(?:\\s+vez)?|tambi[ée]n))?", en: "and(?:\\s+(?:again|then|also))?", pt: "e(?:\\s+(?:depois|tamb[ée]m))?" };

interface TimePlan {
  start: number;
  end: number;
  times: string[];
  lang: Lang;
}

/** Lo que puede venir detrás de una lista de horas sueltas: el final, un signo o la tarea; no «2 y 3 pastillas». */
const AFTER_BARE = `(?=\\s*(?:$|[.,;!?])|\\s+(?:\\p{L}+(?:ar|er|ir)(?:me|te|se|lo|la|le|los|las|les)?|to|of|que|de|cada|tod[ao]s?|every|on|el|los|no|na|hoy|ma[ñn]ana|today|tomorrow|hoje|amanh[ãa]|durante|for|por)(?!\\p{L}))`;
/** ¿La hora lleva algo que la cierra (minutos, am/pm, parte del día)? */
const CLOSED_CLOCK = `(?:\\d{1,2}(?::\\d{2}|\\s?h(?:\\s?\\d{2})?(?!\\p{L}))${HALF}|\\d{1,2}\\s*(?:am|pm|a\\.\\s?m\\.|p\\.\\s?m\\.)(?!\\p{L})|${CLOCK}${HALF}\\s+(?:(?:de|por|en)\\s+la\\s+(?:ma[ñn]ana|tarde|noche|madrugada)|d[ae]\\s+(?:manh[ãa]|tarde|noite|madrugada)))`;

/**
 * «a las 8 y a las 20». En español y portugués la segunda hora tiene que
 * repetir «a las»/«às»: «a las 8 y 20» son las 8:20. En inglés basta
 * con «at 8 am and 8 pm».
 *
 * RE-2 (auditoría del móvil, 2026-12-29): «a las 8, 2 y 10», «a las 8 am y 8
 * pm» y «a las 8:00 y 20:00» guardaban solo la primera. No hace falta
 * repetir «a las» cuando es una lista de tres o cuando la hora de delante ya
 * está cerrada (minutos, am/pm o parte del día): ahí no caben unos minutos.
 */
function findTimes(text: string, repeats = false): TimePlan | null {
  for (const lang of ["es", "en", "pt"] as const) {
    const one = `${CLOCK}${HALF}${PART}`;
    const sep = `(?:\\s*,\\s*(?:${AND[lang]}\\s+)?|\\s+${AND[lang]}\\s+)`;
    const next = lang === "en" ? `(?:at\\s+)?` : `${AT[lang]}\\s+`;
    const loose = `(?:${AT[lang]}\\s+)?`;
    const m =
      cachedRe(`${L}${AT[lang]}\\s+${one}(?:\\s*,\\s*${loose}${one})+\\s*,?\\s+${AND[lang]}\\s+${loose}${one}${R}${AFTER_BARE}`, "iu").exec(text) ??
      (lang === "en" ? null : cachedRe(`${L}${AT[lang]}\\s+${CLOSED_CLOCK}(?:\\s*,\\s*${loose}${CLOSED_CLOCK})*\\s+${AND[lang]}\\s+${loose}${one}${R}${AFTER_BARE}`, "iu").exec(text)) ??
      cachedRe(`${L}${AT[lang]}\\s+${one}(?:${sep}${next}${one})+${R}`, "iu").exec(text);
    if (!m) continue;
    const times = [...m[0].matchAll(cachedRe(`(?<![\\p{L}\\d:])(${one})(?![\\d:])`, "giu"))]
      .map((x) => x[1]!.trim())
      .filter((x) => !cachedRe(`^${AT[lang]}$`, "iu").test(x));
    if (times.length < 2) continue;
    // «at 8 and 10 pm»: la marca del final vale para las de delante.
    let mark = "";
    for (let i = times.length - 1; i >= 0; i--) {
      const own = /(am|pm|a\.\s?m\.|p\.\s?m\.)\s*$/iu.exec(times[i]!);
      if (own) mark = own[1]!;
      else if (mark && /^\d{1,2}(?::\d{2})?$/.test(times[i]!)) times[i] = `${times[i]} ${mark}`;
    }
    // «a las 7 y a las 19»: con una hora de 24 la otra también lo es, así
    // que las 7 son las de la mañana y no las 19 que supone el parser.
    const bare = (x: string) => /^\d{1,2}(?::\d{2})?$/.test(x);
    const is24 = times.some((x) => parseInt(x, 10) > 12);
    return {
      start: m.index,
      end: m.index + m[0].length,
      lang,
      times: is24
        ? times.map((x) => (bare(x) && parseInt(x, 10) < 12 ? `${x} am` : x))
        : times.every(bare) && (times.length >= 3 || repeats)
          ? inOrder(times)
          : times,
    };
  }
  return null;
}
/** «a las 8, 2 y 10»: las tomas de un día van en orden, 8:00, 14:00 y 22:00. */
function inOrder(times: string[]): string[] {
  let last = -1;
  return times.map((x, i) => {
    const [h = 0, m = 0] = x.split(":").map(Number);
    let hour = i === 0 ? (h >= 6 ? h : h === 0 ? 0 : h + 12) : h;
    while (hour * 60 + m <= last && hour + 12 < 24) hour += 12;
    last = hour * 60 + m;
    return `${hour % 12 === 0 ? 12 : hour % 12}:${String(m).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
  });
}
const atPhrase = (lang: Lang, time: string): string =>
  lang === "en" ? `at ${time}` : lang === "pt" ? `às ${time}` : /^(?:1(?!\d)|una\b)/i.test(time) ? `a la ${time}` : `a las ${time}`;

const NUM: Record<string, number> = {
  un: 1, una: 1, um: 1, uma: 1, a: 1, one: 1, dos: 2, two: 2, dois: 2, duas: 2, tres: 3, "três": 3, three: 3, cuatro: 4, four: 4, quatro: 4,
  cinco: 5, five: 5, seis: 6, six: 6, siete: 7, seven: 7, sete: 7, ocho: 8, eight: 8, oito: 8, nueve: 9, nine: 9, nove: 9, diez: 10, ten: 10, dez: 10,
  quince: 15, fifteen: 15, quinze: 15,
};
// «por 3 días de hotel» no es una duración: es lo que se paga («por uma
// semana de tomar…», con el infinitivo detrás, sí lo es).
const DURATION_RE = new RegExp(
  `${L}(?:durante|por|for|during)\\s+(?:los\\s+pr[óo]ximos\\s+|the\\s+next\\s+|os\\s+pr[óo]ximos\\s+)?(\\d{1,2}|${Object.keys(NUM).join("|")})\\s+(d[ií]as?|days?|dias?|semanas?|weeks?)${R}(?!\\s+(?:de|of|do|da|del)\\s+(?!\\p{L}*(?:ar|er|ir|ár|ér|ír)(?![\\p{L}]))\\p{L})`,
  "iu",
);

/** IN-14: «durante 7 días», «for 2 weeks», «por uma semana»: cuántos días y dónde está. */
function readDuration(text: string): { days: number; start: number; end: number } | null {
  const dur = DURATION_RE.exec(text);
  if (!dur) return null;
  const n = /^\d/.test(dur[1]!) ? parseInt(dur[1]!, 10) : (NUM[dur[1]!.toLowerCase()] ?? 0);
  const days = /^(?:sem|week)/iu.test(dur[2]!) ? n * 7 : n;
  return days >= 1 ? { days, start: dur.index, end: dur.index + dur[0].length } : null;
}

/**
 * IN-14: los avisos diarios de una pauta que dura N días, uno por toma y
 * día, y se acaban. Si no caben (más de MAX_REMINDERS_PER_REQUEST), se
 * quedan diarios y se marca `untilDays` para que la respuesta diga que
 * sonarán hasta que se borren.
 */
function forDays(daily: ReminderAction[], days: number, step = 1): ReminderAction[] {
  const each = Math.ceil(days / step);
  if (daily.length * each > MAX_REMINDERS_PER_REQUEST) return daily.map((a) => ({ ...a, untilDays: days }));
  return daily.flatMap((a) =>
    Array.from({ length: each }, (_, k) => {
      const d = new Date(a.dueAt!);
      d.setDate(d.getDate() + k * step);
      return { text: a.text, dueAt: d.toISOString() };
    }),
  );
}
const DAILY_RE = new RegExp(
  `${L}(?:cada\\s+d[ií]a|todos\\s+los\\s+d[ií]as|diariamente|a\\s+diario|every\\s*day|each\\s+day|daily|todo\\s+dia|todos\\s+os\\s+dias)${R}`,
  "iu",
);

const cut = (text: string, start: number, end: number, by: string) =>
  `${text.slice(0, start)} ${by} ${text.slice(end)}`.replace(/\s{2,}/g, " ").replace(/\s+([,.!?])/g, "$1").trim();

/** Arranque de la orden, para poder repetirlo en la segunda mitad. */
const OPENING_RE =
  /^(?:(?:por\s+favor|oye|please|hey)[,\s]+)?(?:recu[ée]rdame|av[íi]same|remind\s+me\s+to|remind\s+me|me\s+lembr[ae]\s+de|me\s+lembr[ae]|lembre-me\s+de)\s+/iu;
const DATE_WORD_RE = new RegExp(
  `${L}(?:pasado\\s+ma[ñn]ana|ma[ñn]ana|hoy|tomorrow|today|depois\\s+de\\s+amanh[ãa]|amanh[ãa]|hoje|(?:el|on|na|no)\\s+(?:${DAY.es}|${DAY.en}|${DAY.pt}))${R}`,
  "iu",
);
const ANY_TIME_RE = new RegExp(`${L}(?:a\\s+las?|at|[àa]s)\\s+${CLOCK}${HALF}${PART}`, "giu");

/** «comprar pan mañana a las 9 y leche a las 10»: dos tareas, dos horas. */
function splitTwoTasks(text: string): [string, string] | null {
  const open = OPENING_RE.exec(text);
  const times = [...text.matchAll(ANY_TIME_RE)];
  if (!open || times.length !== 2) return null;
  const firstEnd = times[0]!.index! + times[0]![0].length;
  const between = text.slice(firstEnd, times[1]!.index!);
  const join = /^\s*,?\s*(?:y|and|e)\s+(?=\S*\p{L}{3})/iu.exec(between);
  if (!join) return null;
  const first = text.slice(0, firstEnd);
  let second = text.slice(firstEnd + join[0].length).replace(OPENING_RE, "");
  if (!DATE_WORD_RE.test(second)) {
    const date = DATE_WORD_RE.exec(first);
    if (date) second = `${second.replace(/[.!?\s]+$/, "")} ${date[0].trim()}`;
  }
  return [first, `${open[0]}${second}`];
}

const DAY_LEAD = `(?:(?:los|el|cada|todos\\s+los|on|every|na|no|[àa]s|nas|aos|toda|todo)\\s+)?(?:${DAY.es}|${DAY.en}|${DAY.pt})`;
const TWO_DAYS_RE = new RegExp(`^(${DAY_LEAD}${R}.*?\\s\\S*\\p{L}{3}.*?)\\s*,?\\s+(?:y|and|e)\\s+(${DAY_LEAD}${R}\\s+.*\\p{L}{3}.*)$`, "iu");
/** «los jueves pagar y los viernes cobrar»: dos tareas, dos días. */
function splitTwoDays(text: string): [string, string] | null {
  const open = OPENING_RE.exec(text);
  const m = open ? TWO_DAYS_RE.exec(text.slice(open[0].length)) : null;
  return m ? [`${open![0]}${m[1]}`, `${open![0]}${m[2]}`] : null;
}

// ───────────── ritmos que no son «cada día» ni «cada semana» ─────────────

const N = `(\\d{1,3}|${Object.keys(NUM).join("|")})`;
const EVERY_HOURS: Array<[Lang, RegExp]> = [
  // En portugués, «a cada 8 horas»: la «a» se va con el ritmo.
  ["es", new RegExp(`${L}(?:a\\s+)?cada\\s+(?:${N}\\s+)?horas?${R}`, "iu")],
  ["en", new RegExp(`${L}every\\s+(?:${N}\\s+)?hours?${R}`, "iu")],
];
const TIMES_A_DAY: Array<[Lang, RegExp]> = [
  ["es", new RegExp(`${L}${N}\\s+veces\\s+(?:al|por)\\s+d[ií]a${R}`, "iu")],
  ["en", new RegExp(`${L}(?:${N}\\s+times|(twice))\\s+(?:a|per)\\s+day${R}`, "iu")],
  ["pt", new RegExp(`${L}${N}\\s+vezes\\s+(?:ao|por)\\s+dia${R}`, "iu")],
];
const EVERY_DAYS: Array<[Lang, RegExp, number]> = [
  ["es", new RegExp(`${L}(?:cada\\s+tercer\\s+d[ií]a|un\\s+d[ií]a\\s+s[ií]\\s+y\\s+(?:otro|uno)\\s+no|d[ií]a\\s+por\\s+medio)${R}`, "iu"), 2],
  ["en", new RegExp(`${L}every\\s+other\\s+day${R}`, "iu"), 2],
  ["pt", new RegExp(`${L}dia\\s+sim,?\\s+dia\\s+n[ãa]o${R}`, "iu"), 2],
  ["en", new RegExp(`${L}every\\s+other\\s+week${R}`, "iu"), 14],
  ["es", new RegExp(`${L}(?:cada\\s+quincena|quincenalmente)${R}`, "iu"), 15],
];
const EVERY_N: Array<[Lang, RegExp]> = [
  ["es", new RegExp(`${L}(?:a\\s+)?cada\\s+${N}\\s+(d[ií]as?|semanas?)${R}`, "iu")],
  ["en", new RegExp(`${L}every\\s+${N}\\s+(days?|weeks?)${R}`, "iu")],
];
/** «desde las 7», «starting at 8», «a partir das 9»: es la hora del primero. */
const FROM: Array<[RegExp, string]> = [
  [new RegExp(`${L}(?:desde|a\\s+partir\\s+de|empezando|comenzando|iniciando)\\s+(?:a\\s+|desde\\s+)?(las?)\\s+(?=\\S)`, "iu"), "a $1 "],
  [new RegExp(`${L}(?:starting|beginning|from)\\s+(?:at\\s+|from\\s+)?(?=${CLOCK})`, "iu"), "at "],
  [new RegExp(`${L}(?:desde|a\\s+partir\\s+d?|come[çc]ando)\\s*(?:[àa]s|as)\\s+(?=\\S)`, "iu"), "às "],
  [new RegExp(`${L}(?:desde|a\\s+partir\\s+de|empezando|starting|from|beginning|come[çc]ando)\\s+(?=(?:hoy|ma[ñn]ana|el|today|tomorrow|on|hoje|amanh[ãa])\\s)`, "iu"), ""],
];
const fromTime = (t: string): string => FROM.reduce((x, [re, by]) => x.replace(re, by), t);
const num = (w: string | undefined): number => (w === undefined ? 1 : /^\d/.test(w) ? parseInt(w, 10) : (NUM[w.toLowerCase()] ?? 0));

/** De noche no se avisa para beber agua cada hora: solo lo que va cada 4 horas o más suena de madrugada. */
const DAY_FROM = 8;
const DAY_TO = 22;
/** Cuántos avisos sueltos se dejan puestos cuando el ritmo es cada varios días. */
const AHEAD_DAYS = 120;
const AHEAD_MAX = 20;

/**
 * «Cada 8 horas», «tres veces al día», «cada 15 días» (2026-12-22). El
 * teléfono solo sabe repetir por día, semana, mes o año: las horas se
 * vuelven varios avisos diarios y los días sueltos, los próximos avisos con
 * su fecha. Antes NIDO contestaba preguntando para cuándo.
 */
function rhythm(text: string, now: Date, days?: number): ReminderAction[] | null {
  const daily = (at: Date[], body: string): ReminderAction[] | null => {
    const probe = extractReminderAction(body, now);
    if (!probe) return null;
    const each = at.map((d) => ({ text: probe.text, dueAt: d.toISOString(), repeat: "day" as const }));
    // IN-14: «cada 8 horas durante 7 días» se acaba a los 7 días.
    return days ? forDays(each, days) : each;
  };
  const at = (h: number, m = 0): Date => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
    if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
    return d;
  };
  for (const [, re] of EVERY_HOURS) {
    const m = re.exec(text);
    if (!m) continue;
    const n = num(m[1]);
    if (n < 1 || n > 12 || 24 % n !== 0) return null;
    let body = fromTime(cut(text, m.index, m.index + m[0].length, ""));
    // ¿Dice a qué hora empieza? («cada 8 horas desde las 7»)
    const start = extractReminderAction(body, now);
    if (!start) return null;
    const first = start.dueAt ? new Date(start.dueAt) : new Date(now.getTime() + n * 3_600_000);
    if (start.dueAt) body = `${OPENING_RE.exec(body)?.[0] ?? ""}${start.text}`;
    const mm = first.getMinutes();
    const hours = n >= 4 ? Array.from({ length: 24 / n }, (_, i) => (first.getHours() + i * n) % 24) : Array.from({ length: Math.floor((DAY_TO - DAY_FROM) / n) + 1 }, (_, i) => DAY_FROM + i * n);
    return daily(hours.map((h) => at(h, n >= 4 ? mm : 0)), body);
  }
  for (const [, re] of TIMES_A_DAY) {
    const m = re.exec(text);
    if (!m) continue;
    const n = m[2] ? 2 : num(m[1]);
    const plan: Record<number, number[]> = { 1: [9], 2: [9, 21], 3: [8, 14, 20], 4: [8, 12, 16, 20] };
    if (!plan[n]) return null;
    return daily(plan[n]!.map((h) => at(h)), cut(text, m.index, m.index + m[0].length, ""));
  }
  let step = 0;
  let body = text;
  for (const [, re, every] of EVERY_DAYS) {
    const m = re.exec(text);
    if (!m) continue;
    step = every;
    body = cut(text, m.index, m.index + m[0].length, "");
    break;
  }
  if (!step) {
    for (const [, re] of EVERY_N) {
      const m = re.exec(text);
      if (!m) continue;
      step = num(m[1]) * (/^(?:sem|week)/iu.test(m[2]!) ? 7 : 1);
      body = cut(text, m.index, m.index + m[0].length, "");
      break;
    }
  }
  if (step < 2 || step > 90) return null;
  const a = extractReminderAction(fromTime(body), now);
  if (!a) return null;
  const first = a.dueAt ? new Date(a.dueAt) : new Date(now.getFullYear(), now.getMonth(), now.getDate() + step, 9, 0);
  // IN-14: «cada 2 días durante 2 semanas» son las tomas de esas dos semanas.
  const count = days ? Math.ceil(days / step) : Math.max(3, Math.min(AHEAD_MAX, Math.floor(AHEAD_DAYS / step)));
  if (count > MAX_REMINDERS_PER_REQUEST) return null;
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(first);
    d.setDate(d.getDate() + i * step);
    return { text: a.text, dueAt: d.toISOString(), ...(days ? {} : { runsOut: true as const }) };
  });
}

// ───────────── ritmos de meses, y dos fechas en una frase (2026-12-29) ─────────────

const NTH: Array<[RegExp, number]> = [
  [/^(?:primer|first|primeir)/iu, 1], [/^(?:segund|second)/iu, 2], [/^(?:tercer|third|terceir)/iu, 3], [/^(?:cuart|fourth|quart)/iu, 4], [/^(?:[úu]ltim|last)/iu, 5],
];
/** RE-6: «el primer lunes de cada mes», «the last friday of every month», «toda primeira segunda do mês». */
const NTH_WEEKDAY: Array<[Lang, RegExp]> = [
  ["es", new RegExp(`${L}(?:(?:cada|todos\\s+los|el|los)\\s+)?(primer(?:o|os)?|segundos?|tercer(?:o|os)?|cuartos?|[úu]ltimos?)\\s+(${DAY.es})\\s+(?:de\\s+(?:cada|todos\\s+los)\\s+mes(?:es)?|de\\s+mes|del\\s+mes(?<=(?:cada|todos\\s+los)\\s.{0,40}))${R}`, "iu")],
  ["en", new RegExp(`${L}(?:on\\s+)?(?:(?:the|every)\\s+)?(first|second|third|fourth|last)\\s+(${DAY.en})\\s+(?:of\\s+)?(?:every|each)\\s+month${R}|${L}every\\s+(first|second|third|fourth|last)\\s+(${DAY.en})\\s+of\\s+the\\s+month${R}`, "iu")],
  ["pt", new RegExp(`${L}(?:(?:n[ao]|a|o)\\s+)?(primeir[ao]|segund[ao]|terceir[ao]|quart[ao]|[úu]ltim[ao])\\s+(${DAY.pt})\\s+de\\s+(?:cada|todo)\\s+m[êe]s${R}|${L}tod[ao]\\s+(primeir[ao]|segund[ao]|terceir[ao]|quart[ao]|[úu]ltim[ao])\\s+(${DAY.pt})\\s+do\\s+m[êe]s${R}`, "iu")],
];
const LAST_DAY_EACH_MONTH = new RegExp(
  `${L}(?:(?:el|on\\s+the|the|no|o)\\s+)?(?:[úu]ltimo\\s+d[ií]a\\s+de\\s+(?:cada|todos\\s+(?:los|os))\\s+m[eê]s(?:es)?|last\\s+day\\s+of\\s+(?:every|each)\\s+month)${R}`,
  "iu",
);
const EVERY_MONTHS: RegExp[] = [
  new RegExp(`${L}(?:a\\s+)?cada\\s+${N}\\s+meses${R}`, "iu"),
  new RegExp(`${L}every\\s+(?:${N}|(other))\\s+months?${R}`, "iu"),
];
/** Cuántos avisos con fecha se dejan puestos cuando el ritmo es de meses. */
const AHEAD_MONTHS = 12;

/** Los avisos con fecha de un ritmo de meses que el teléfono no sabe repetir, o null. */
function monthly(text: string, now: Date): ReminderAction[] | null {
  const dated = (body: string, dates: Date[]): ReminderAction[] | null => {
    const a = extractReminderAction(fromTime(body), now);
    if (!a) return null;
    const clock = a.dueAt ? new Date(a.dueAt) : null;
    const out = dates
      .map((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), clock?.getHours() ?? 9, clock?.getMinutes() ?? 0))
      .filter((d) => d.getTime() > now.getTime())
      .slice(0, AHEAD_MONTHS);
    const title = a.text.replace(/^(?:y|and|e)\s+/iu, "");
    return out.map((d) => ({ text: title, dueAt: d.toISOString(), runsOut: true as const }));
  };
  const months = Array.from({ length: AHEAD_MONTHS + 1 }, (_, i) => i);
  for (const [lang, re] of NTH_WEEKDAY) {
    const m = re.exec(text);
    if (!m) continue;
    const nth = NTH.find(([w]) => w.test((m[1] ?? m[3])!))?.[1] ?? 0;
    const day = dayIndex(lang, (m[2] ?? m[4])!);
    if (!nth || day < 0) return null;
    return dated(cut(text, m.index, m.index + m[0].length, ""), months.map((k) => nthWeekday(now.getFullYear(), now.getMonth() + k, day, nth)));
  }
  const last = LAST_DAY_EACH_MONTH.exec(text);
  if (last) {
    return dated(cut(text, last.index, last.index + last[0].length, ""), months.map((k) => new Date(now.getFullYear(), now.getMonth() + k + 1, 0)));
  }
  for (const re of EVERY_MONTHS) {
    const m = re.exec(text);
    if (!m) continue;
    const step = m[2] ? 2 : num(m[1]);
    if (step < 2 || step > 24) return null;
    const body = cut(text, m.index, m.index + m[0].length, "");
    const a = extractReminderAction(fromTime(body), now);
    if (!a) return null;
    // Sin fecha de arranque, el primero es dentro de ese plazo.
    const start = a.dueAt && DATE_IN_RE.test(body) ? new Date(a.dueAt) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const lead = a.dueAt && DATE_IN_RE.test(body) ? 0 : step;
    const count = Math.max(4, Math.ceil(AHEAD_MONTHS / step));
    const dates = Array.from({ length: count }, (_, i) => {
      const month = start.getMonth() + lead + i * step;
      const end = new Date(start.getFullYear(), month + 1, 0).getDate();
      return new Date(start.getFullYear(), month, Math.min(start.getDate(), end));
    });
    return dated(body, dates);
  }
  return null;
}

const MONTH =
  "enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep?tiembre|octubre|noviembre|diciembre|janeiro|fevereiro|mar[çc]o|maio|junho|julho|setembro|outubro|novembro|dezembro";
const EN_MONTH = "january|february|march|april|may|june|july|august|september|october|november|december";
const DAY_N = "\\d{1,2}";
/** RE-8: «mañana y pasado», «el 24 y 31 de enero», «el 5 y el 20 de cada mes»: cada fecha, su aviso. */
function twoDates(text: string): string[] | null {
  const near: Array<[RegExp, string[]]> = [
    [cachedRe(`${L}ma[ñn]ana\\s+y\\s+pasado(?:\\s+ma[ñn]ana)?${R}`, "iu"), ["mañana", "pasado mañana"]],
    [cachedRe(`${L}hoy\\s+y\\s+ma[ñn]ana${R}`, "iu"), ["hoy", "mañana"]],
    [cachedRe(`${L}today\\s+and\\s+tomorrow${R}`, "iu"), ["today", "tomorrow"]],
    [cachedRe(`${L}tomorrow\\s+and\\s+the\\s+day\\s+after(?:\\s+tomorrow)?${R}`, "iu"), ["tomorrow", "the day after tomorrow"]],
    [cachedRe(`${L}hoje\\s+e\\s+amanh[ãa]${R}`, "iu"), ["hoje", "amanhã"]],
    [cachedRe(`${L}amanh[ãa]\\s+e\\s+depois(?:\\s+de\\s+amanh[ãa])?${R}`, "iu"), ["amanhã", "depois de amanhã"]],
  ];
  for (const [re, days] of near) {
    const m = re.exec(text);
    if (m) return days.map((d) => cut(text, m.index, m.index + m[0].length, d));
  }
  const es = cachedRe(
    `${L}((?:el|los|no|nos)\\s+(?:d[ií]as?\\s+)?|dias?\\s+)?(${DAY_N}(?:\\s*,\\s*(?:(?:el|o)\\s+)?${DAY_N})*\\s+[ye]\\s+(?:(?:el|o|no|dia)\\s+)?${DAY_N})\\s+de\\s+(${MONTH}|cada\\s+m[eê]s|todos\\s+(?:los|os)\\s+meses)(\\s+de\\s+\\d{4})?${R}`,
    "iu",
  ).exec(text);
  if (es) {
    return [...es[2]!.matchAll(/\d{1,2}/gu)].map((x) => cut(text, es.index, es.index + es[0].length, `el ${x[0]} de ${es[3]}${es[4] ?? ""}`));
  }
  const nth = `${DAY_N}(?:st|nd|rd|th)?`;
  const en = cachedRe(`${L}(?:on\\s+)?(${EN_MONTH})\\s+(${nth}(?:\\s*,\\s*${nth})*\\s*,?\\s+and\\s+${nth})${R}`, "iu").exec(text);
  if (en) return [...en[2]!.matchAll(/\d{1,2}/gu)].map((x) => cut(text, en.index, en.index + en[0].length, `on ${en[1]} ${x[0]}`));
  return null;
}

// ───────────── excepciones, finales y arranques (RE-5) ─────────────

const DATE_SRC = [
  "pasado\\s+ma[ñn]ana|ma[ñn]ana|hoy|today|tomorrow|hoje|depois\\s+de\\s+amanh[ãa]|amanh[ãa]",
  `(?:(?:el|la|a|o|on|the)\\s+)?(?:d[ií]a\\s+)?${DAY_N}\\s+de\\s+(?:${MONTH})(?:\\s+de\\s+\\d{4})?`,
  `(?:on\\s+)?(?:${EN_MONTH})\\s+${DAY_N}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?`,
  "(?:el\\s+)?\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?",
  `(?:(?:el|la|a|o|on|this|next|este|esta|na|no)\\s+)?(?:pr[óo]xim[oa]\\s+|next\\s+)?(?:${DAY.es}|${DAY.en}|${DAY.pt})(?:\\s+que\\s+vie?ne|\\s+que\\s+vem)?`,
  `(?:el|no)\\s+(?:d[ií]a\\s+)?${DAY_N}(?!\\s*(?:de\\s|[:/]))|dia\\s+${DAY_N}|the\\s+${DAY_N}(?:st|nd|rd|th)`,
].join("|");
const DATE_IN_RE = new RegExp(`${L}(?:${DATE_SRC})${R}`, "iu");
const UNTIL_RE = new RegExp(`${L}(?:hasta|until|till|at[ée])\\s+(${DATE_SRC})${R}`, "iu");
const SINCE_RE = new RegExp(
  `${L}(?:(?:empezando|comenzando|iniciando|starting|beginning|come[çc]ando)\\s+(?:a\\s+partir\\s+de\\s+|desde\\s+|from\\s+)?|a\\s+partir\\s+d[eao]?\\s*|desde\\s+|from\\s+)(?:el\\s+|l\\s+)?(${DATE_SRC})${R}(?!\\s+(?:to|through|thru)\\s+(?:${DAY.en})(?!\\p{L}))`,
  "iu",
);
const ANY_DAY = `(?:${DAY.es}|${DAY.en}|${DAY.pt})`;
const EXCEPT_RE = new RegExp(
  `${L},?\\s*(?:menos|excepto|salvo|except(?:\\s+(?:on|for))?|but\\s+not(?:\\s+on)?|exceto|fora)\\s+(?:(?:los|el|on|aos?|[àa]s?|n[ao]s?|os?|every|cada)\\s+)?((?:${ANY_DAY})(?:(?:\\s*,\\s*|\\s+(?:y|e|and)\\s+)(?:(?:los|el|on|aos?|[àa]s?|n[ao]s?|os?)\\s+)?${ANY_DAY})*|fin(?:es)?\\s+de\\s+semana|weekends|(?:fim|fins)\\s+de\\s+semana)${R}`,
  "iu",
);
const REPEATS_RE = new RegExp(
  `${L}(?:cada|tod[ao]s?\\s+(?:los|las|os|as)|tod[ao]\\s+(?:dia|noite|manh[ãa]|semana|${DAY.pt})|every|each|daily|weekly|a\\s+diario|diariamente|semanalmente|entre\\s+semana|weekdays)${R}`,
  "iu",
);
/** «Todos los martes menos el 5 de enero»: un día suelto que se salta. */
const EXCEPT_DATE_RE = new RegExp(
  `${L},?\\s*(?:menos|excepto|salvo|except(?:\\s+(?:on|for))?|exceto)\\s+((?:(?:el|o|on|no)\\s+)?(?:d[ií]a\\s+)?${DAY_N}\\s+de\\s+(?:${MONTH})|(?:on\\s+)?(?:${EN_MONTH})\\s+${DAY_N}(?:st|nd|rd|th)?)${R}`,
  "iu",
);
const midnight = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

interface Limits {
  text: string;
  except: Set<number>;
  skip?: Date;
  until?: Date;
  since?: Date;
}

/** «menos los domingos», «hasta el viernes», «a partir del lunes»: se leen y salen de la frase. */
function readLimits(raw: string, now: Date): Limits | null {
  let text = raw;
  const out: Limits = { text, except: new Set() };
  const ex = EXCEPT_RE.exec(text);
  if (ex) {
    if (/semana|weekend/iu.test(ex[1]!)) [0, 6].forEach((d) => out.except.add(d));
    for (const w of ex[1]!.matchAll(cachedRe(`${L}${ANY_DAY}${R}`, "giu"))) {
      const d = (["es", "en", "pt"] as const).map((l) => (cachedRe(`^(?:${DAY[l]})$`, "iu").test(w[0]) ? dayIndex(l, w[0]) : -1)).find((x) => x >= 0);
      if (d !== undefined) out.except.add(d);
    }
    text = cut(text, ex.index, ex.index + ex[0].length, "");
  }
  const readDate = (phrase: string): Date | null => {
    const iso = parseReminderDateTime(/^\d/.test(phrase) ? `el ${phrase}` : phrase, now);
    return iso ? midnight(new Date(iso)) : /^(?:hoy|today|hoje)$/iu.test(phrase) ? midnight(now) : null;
  };
  const sk = EXCEPT_DATE_RE.exec(text);
  if (sk) {
    const d = readDate(sk[1]!);
    if (d) {
      out.skip = d;
      text = cut(text, sk.index, sk.index + sk[0].length, "");
    }
  }
  const un = UNTIL_RE.exec(text);
  const repeats = (t: string) => REPEATS_RE.test(t) || findDays(t)?.weekly === true;
  if (un && (repeats(text) || SINCE_RE.test(text) || TIMES_A_DAY.some(([, re]) => re.test(text)))) {
    const d = readDate(un[1]!);
    if (d) {
      out.until = d;
      text = cut(text, un.index, un.index + un[0].length, "");
    }
  }
  const si = SINCE_RE.exec(text);
  if (si && (out.until || repeats(text))) {
    const d = readDate(si[1]!);
    if (d) {
      out.since = d;
      text = cut(text, si.index, si.index + si[0].length, "");
      // «desde el lunes hasta el viernes a las 8»: cada día entre los dos.
      if (out.until && out.until.getTime() < d.getTime()) out.until = new Date(out.until.getFullYear(), out.until.getMonth(), out.until.getDate() + 7);
      if (out.until && !repeats(text)) text = text.replace(OPENING_RE, (o) => `${o}todos los días `);
    }
  }
  if (!out.except.size && !out.until && !out.since && !out.skip) return null;
  out.text = text;
  return out;
}

/** Los avisos de la frase, sin sus límites y con ellos puestos después. */
function withLimits(lim: Limits, now: Date): ReminderAction[] | null {
  // El arranque se lee como si fuera la víspera por la noche: el primero cae ese día.
  const from = lim.since && lim.since.getTime() > now.getTime() ? new Date(lim.since.getTime() - 1000) : now;
  const plan = (at: Date): ReminderAction[] | null => {
    const many = expandPlain(lim.text, at);
    if (many) return many;
    const one = extractReminderAction(lim.text, at);
    return one?.dueAt ? [one] : null;
  };
  let base = plan(from);
  if (!base) return null;
  const repeats = base.some((a) => a.repeat) || base.length > 1;
  if (!repeats) return null;
  if (lim.except.size) {
    base = base.flatMap((a) => {
      if (a.repeat !== "day") return lim.except.has(new Date(a.dueAt!).getDay()) ? [] : [a];
      const kept = [0, 1, 2, 3, 4, 5, 6].filter((d) => !lim.except.has(d));
      return kept.map((day) => {
        const d = new Date(a.dueAt!);
        d.setDate(d.getDate() + ((day - d.getDay() + 7) % 7));
        return { ...a, dueAt: d.toISOString(), repeat: "week" as const };
      });
    });
  }
  const step = (a: ReminderAction) => (a.repeat === "day" ? 1 : a.repeat === "week" ? 7 : 0);
  const unroll = (a: ReminderAction, days: number, runsOut: boolean): ReminderAction[] =>
    Array.from({ length: Math.max(0, Math.ceil(days / step(a))) }, (_, i) => {
      const d = new Date(a.dueAt!);
      d.setDate(d.getDate() + i * step(a));
      return { text: a.text, dueAt: d.toISOString(), ...(runsOut ? { runsOut: true as const } : {}) };
    });
  if (lim.until) {
    const end = new Date(lim.until.getFullYear(), lim.until.getMonth(), lim.until.getDate() + 1).getTime();
    const daysLeft = Math.round((midnight(new Date(end)).getTime() - midnight(from).getTime()) / 86_400_000) + 1;
    const all = base
      .flatMap((a) => (step(a) ? unroll(a, daysLeft, false) : [{ text: a.text, dueAt: a.dueAt, ...(a.repeat ? { repeat: a.repeat } : {}) }]))
      .filter((a) => new Date(a.dueAt!).getTime() < end);
    if (all.length === 0) return null;
    if (all.length <= MAX_REMINDERS_PER_REQUEST) return all;
    return base.map((a) => ({ ...a, untilDays: daysLeft }));
  }
  if (lim.skip) {
    const room = Math.max(1, Math.floor(MAX_REMINDERS_PER_REQUEST / base.length));
    base = base.flatMap((a) => (step(a) ? unroll(a, step(a) * Math.min(room, step(a) === 1 ? 30 : AHEAD_MAX), true) : [a]));
    base = base.filter((a) => midnight(new Date(a.dueAt!)).getTime() !== lim.skip!.getTime());
  } else if (from !== now) {
    // El teléfono repite desde hoy: si el primer día aún no ha llegado, los
    // avisos van con su fecha y se dice hasta cuándo quedan puestos.
    const room = Math.max(1, Math.floor(MAX_REMINDERS_PER_REQUEST / base.length));
    base = base.flatMap((a) => {
      if (!step(a)) return [a];
      const before = new Date(a.dueAt!);
      before.setDate(before.getDate() - step(a));
      return before.getTime() <= now.getTime() ? [a] : unroll(a, step(a) * Math.min(room, step(a) === 1 ? 30 : AHEAD_MAX), true);
    });
  }
  return base.length <= MAX_REMINDERS_PER_REQUEST ? base : null;
}

/** Los avisos que pide la frase cuando son más de uno, o null. */
export function expandReminders(userText: string, now: Date = new Date()): ReminderAction[] | null {
  if (userText.trim().length > 400) return null;
  const said = plainBefore(userText.trim(), now);
  // Dos cantidades son dos tomas: cada una con la suya, y las dos o ninguna.
  const doses = splitDoses(said);
  if (doses) {
    const each = doses.map((d) => expandReminders(d, now) ?? [extractReminderAction(d, now)]);
    if (each.every((l) => l.every((x) => x?.dueAt))) return (each.flat() as ReminderAction[]).sort((x, y) => x.dueAt!.localeCompare(y.dueAt!));
  }
  const raw = plainWhen(said, now);
  const lim = readLimits(raw, now);
  const out = (lim ? withLimits(lim, now) : null) ?? expandPlain(raw, now);
  return out ? out.sort((a, b) => a.dueAt!.localeCompare(b.dueAt!)) : null;
}

function expandPlain(raw: string, now: Date): ReminderAction[] | null {
  // IN-14 (auditoría 2026-12-23): la duración se lee ANTES que el ritmo y
  // que las horas sueltas. Antes solo contaba junto a «todos los días»:
  // «cada 8 horas durante 7 días» sonaba para siempre con «durante 7 días»
  // en el título, y «a las 8 y a las 20 durante 7 días» creaba dos avisos
  // de un solo día.
  const dur = readDuration(raw);
  const days = dur?.days ?? 0;
  const text = dur ? cut(raw, dur.start, dur.end, "") : raw;
  const paced = (days ? null : monthly(text, now)) ?? rhythm(text, now, days || undefined);
  if (paced && paced.length <= MAX_REMINDERS_PER_REQUEST) return paced.sort((a, b) => a.dueAt!.localeCompare(b.dueAt!));
  let variants: string[] = [text];
  const apply = (find: (t: string) => string[] | null) => {
    variants = variants.flatMap((v) => find(v) ?? [v]);
  };

  {
    apply((v) => {
      const d = findDays(v);
      if (!d) return null;
      // «de lunes a viernes a las 7»: entre semana, a esa hora, es la mañana.
      // El extractor lee «a las 7» a secas como las 7 de la tarde.
      const routine = d.weekly && [1, 2, 3, 4, 5].every((x) => d.days.includes(x));
      const body = routine ? v.replace(cachedRe(`${L}(${AT[d.lang]}\\s+[4-7](?::\\d{2}|\\s+y\\s+media|\\s+e\\s+meia)?)(?!\\s*(?:am|pm|a\\.|p\\.|h|:|\\d|de\\s+la|da\\s|in\\s+the|y\\s|e\\s))${R}`, "iu"), (m) => `${m} ${{ es: "de la mañana", en: "am", pt: "da manhã" }[d.lang]}`) : v;
      const e = body === v ? d : findDays(body)!;
      return e.days.map((x) => cut(body, e.start, e.end, dayPhrase(e.lang, x, e.weekly)));
    });
  }
  apply((v) => {
    const t = findTimes(v, days > 0 || REPEATS_RE.test(v));
    return t ? t.times.map((x) => cut(v, t.start, t.end, atPhrase(t.lang, x))) : null;
  });
  apply(twoDates);
  if (variants.length === 1 && days === 0) {
    const two = splitTwoTasks(text) ?? splitTwoDays(text);
    if (two) variants = two;
  }
  if (variants.length === 1 && days < 1) return null;
  if (variants.length > MAX_REMINDERS_PER_REQUEST) return null;

  const firsts: ReminderAction[] = [];
  for (const v of variants) {
    const a = extractReminderAction(v, now);
    // Si una de las partes no se entiende, no se crea la mitad: decide
    // el camino de siempre.
    if (!a?.dueAt) return null;
    firsts.push({ text: a.text, dueAt: a.dueAt, ...(a.repeat ? { repeat: a.repeat } : {}) });
  }
  let out: ReminderAction[] = firsts;
  if (days >= 1) {
    // Cada aviso, una vez al día (o a la semana, si es de un día de la
    // semana) mientras dure; el mes y el año no se acaban en días.
    const byDay = firsts.filter((a) => a.repeat !== "week" && a.repeat !== "month" && a.repeat !== "year");
    const byWeek = firsts.filter((a) => a.repeat === "week");
    const rest = firsts.filter((a) => a.repeat === "month" || a.repeat === "year").map((a) => ({ ...a, untilDays: days }));
    const asDaily = byDay.map((a) => ({ ...a, repeat: "day" as const }));
    const asWeekly = byWeek.map((a) => ({ ...a, repeat: "week" as const }));
    const unrolledDays = forDays(asDaily, days);
    const unrolledWeeks = forDays(asWeekly, days, 7);
    out = [...unrolledDays, ...unrolledWeeks, ...rest];
    if (out.length > MAX_REMINDERS_PER_REQUEST) out = [...asDaily, ...asWeekly, ...rest].map((a): ReminderAction => ({ ...a, untilDays: days }));
  }
  const seen = new Set<string>();
  const unique = out
    .filter((a) => {
      const key = `${a.text}|${a.dueAt}|${a.repeat ?? ""}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.dueAt!.localeCompare(b.dueAt!));
  return unique.length > 1 || days >= 1 ? unique : null;
}

/**
 * IN-14: «tomar el antibiótico durante 7 días» sin hora. Guardarlo sin
 * hora y con «durante 7 días» en el título dejaba un aviso de una vez:
 * se pide la hora con la duración. Devuelve los días, o null.
 */
export function durationWithoutTime(userText: string, now: Date = new Date()): number | null {
  if (userText.trim().length > 400) return null;
  const raw = plainWhen(userText.trim(), now);
  const dur = readDuration(raw);
  if (!dur) return null;
  const a = extractReminderAction(cut(raw, dur.start, dur.end, ""), now);
  return a && !a.dueAt ? dur.days : null;
}

/** La confirmación: cada aviso con su cuándo, sin resumir de más. */
export function multiReminderText(
  saved: Array<{ text: string; when: string }>,
  failed: number,
  lang: Lang,
  /** IN-14: pidió «durante N días» y los avisos quedaron diarios, sin fin. */
  untilDays?: number,
  /** RE-6: el ritmo no se acaba, pero los avisos sí: se dice cuándo suena el último. */
  runsOut?: boolean,
): string {
  const same = saved.every((s) => s.text === saved[0]!.text);
  const line = (s: { text: string; when: string }) => `- ${s.when.trim()}${same ? "" : `: ${s.text}`}`;
  const lines =
    saved.length <= 8
      ? saved.map(line)
      : [
          ...saved.slice(0, 3).map(line),
          lang === "en"
            ? `- and ${saved.length - 4} more in between`
            : lang === "pt"
              ? `- e mais ${saved.length - 4} no meio`
              : `- y ${saved.length - 4} más entre medias`,
          line(saved[saved.length - 1]!),
        ];
  const n = saved.length;
  const head =
    lang === "en"
      ? `Done, I saved ${n} reminder${n === 1 ? "" : "s"}${same ? `: “${saved[0]!.text}”` : ""}`
      : lang === "pt"
        ? `Pronto, guardei ${n} ${n === 1 ? "lembrete" : "lembretes"}${same ? `: “${saved[0]!.text}”` : ""}`
        : `Listo, guardé ${n} ${n === 1 ? "recordatorio" : "recordatorios"}${same ? `: «${saved[0]!.text}»` : ""}`;
  const bad =
    failed === 0
      ? ""
      : lang === "en"
        ? `\n\n${failed} could not be saved. Ask me again for the ${failed === 1 ? "one" : "ones"} missing from the list.`
        : lang === "pt"
          ? `\n\n${failed} não ${failed === 1 ? "pôde ser guardado. Peça de novo o que falta" : "puderam ser guardados. Peça de novo os que faltam"} na lista.`
          : `\n\n${failed} no se ${failed === 1 ? "pudo guardar. Pídeme otra vez el que falta" : "pudieron guardar. Pídeme otra vez los que faltan"} en la lista.`;
  const endless = !untilDays
    ? ""
    : lang === "en"
      ? `\n\nNote: I can't create that many separate reminders, so they'll ring every day until you delete them. Delete them when the ${untilDays} days are over.`
      : lang === "pt"
        ? `\n\nAtenção: não consigo criar tantos lembretes separados, então eles vão tocar todo dia até você apagá-los. Apague quando terminarem os ${untilDays} dias.`
        : `\n\nOjo: no puedo crear tantos avisos sueltos, así que sonarán cada día hasta que los borres. Bórralos cuando acaben los ${untilDays} días.`;
  const last = saved[saved.length - 1]?.when.trim() ?? "";
  const ends = !runsOut
    ? ""
    : lang === "en"
      ? `\n\nThey don't go on forever: the last one is ${last}. When it rings, ask me again and I'll set the next ones.`
      : lang === "pt"
        ? `\n\nEles não continuam para sempre: o último é ${last}. Quando ele tocar, peça de novo e eu coloco os próximos.`
        : `\n\nNo siguen para siempre: el último es ${last}. Cuando suene, pídemelo otra vez y pongo los siguientes.`;
  return `${head}\n${lines.join("\n")}${bad}${endless}${ends}`;
}
