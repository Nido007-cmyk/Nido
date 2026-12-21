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
import { extractReminderAction, type ReminderAction } from "./actionRouter";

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
    const words = [...m[0].matchAll(new RegExp(`${L}(${DAY[lang]})${R}`, "giu"))].map((x) => x[1]!);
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

/**
 * «a las 8 y a las 20». En español y portugués la segunda hora tiene que
 * repetir «a las»/«às»: «a las 8 y 20» son las 8:20. En inglés basta
 * con «at 8 am and 8 pm».
 */
function findTimes(text: string): TimePlan | null {
  for (const lang of ["es", "en", "pt"] as const) {
    const one = `${CLOCK}${HALF}${PART}`;
    const sep = `(?:\\s*,\\s*(?:${AND[lang]}\\s+)?|\\s+${AND[lang]}\\s+)`;
    const next = lang === "en" ? `(?:at\\s+)?` : `${AT[lang]}\\s+`;
    const m = new RegExp(`${L}${AT[lang]}\\s+${one}(?:${sep}${next}${one})+${R}`, "iu").exec(text);
    if (!m) continue;
    const times = [...m[0].matchAll(new RegExp(`(?<![\\p{L}\\d:])(${one})(?![\\d:])`, "giu"))]
      .map((x) => x[1]!.trim())
      .filter((x) => !new RegExp(`^${AT[lang]}$`, "iu").test(x));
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
    const is24 = times.some((x) => parseInt(x, 10) > 12);
    return {
      start: m.index,
      end: m.index + m[0].length,
      lang,
      times: times.map((x) => (is24 && /^\d{1,2}(?::\d{2})?$/.test(x) && parseInt(x, 10) < 12 ? `${x} am` : x)),
    };
  }
  return null;
}
const atPhrase = (lang: Lang, time: string): string =>
  lang === "en" ? `at ${time}` : lang === "pt" ? `às ${time}` : /^(?:1(?!\d)|una\b)/i.test(time) ? `a la ${time}` : `a las ${time}`;

const NUM: Record<string, number> = {
  un: 1, una: 1, um: 1, uma: 1, a: 1, one: 1, dos: 2, two: 2, dois: 2, duas: 2, tres: 3, "três": 3, three: 3, cuatro: 4, four: 4, quatro: 4,
  cinco: 5, five: 5, seis: 6, six: 6, siete: 7, seven: 7, sete: 7, ocho: 8, eight: 8, oito: 8, nueve: 9, nine: 9, nove: 9, diez: 10, ten: 10, dez: 10,
  quince: 15, fifteen: 15, quinze: 15,
};
const DURATION_RE = new RegExp(
  `${L}(?:durante|por|for|during)\\s+(?:los\\s+pr[óo]ximos\\s+|the\\s+next\\s+|os\\s+pr[óo]ximos\\s+)?(\\d{1,2}|${Object.keys(NUM).join("|")})\\s+(d[ií]as?|days?|dias?|semanas?|weeks?)${R}`,
  "iu",
);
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

/** Los avisos que pide la frase cuando son más de uno, o null. */
export function expandReminders(userText: string, now: Date = new Date()): ReminderAction[] | null {
  const text = userText.trim();
  if (text.length > 400) return null;
  let variants: string[] = [text];
  const apply = (find: (t: string) => string[] | null) => {
    variants = variants.flatMap((v) => find(v) ?? [v]);
  };

  // La duración solo tiene sentido con una repetición diaria.
  let days = 0;
  const dur = DURATION_RE.exec(text);
  if (dur && DAILY_RE.test(text)) {
    const n = /^\d/.test(dur[1]!) ? parseInt(dur[1]!, 10) : (NUM[dur[1]!.toLowerCase()] ?? 0);
    days = /^(?:sem|week)/iu.test(dur[2]!) ? n * 7 : n;
    if (days >= 1) variants = [cut(text, dur.index, dur.index + dur[0].length, "")];
  }
  if (days === 0) {
    apply((v) => {
      const d = findDays(v);
      return d ? d.days.map((x) => cut(v, d.start, d.end, dayPhrase(d.lang, x, d.weekly))) : null;
    });
  }
  apply((v) => {
    const t = findTimes(v);
    return t ? t.times.map((x) => cut(v, t.start, t.end, atPhrase(t.lang, x))) : null;
  });
  if (variants.length === 1 && days === 0) {
    const two = splitTwoTasks(text);
    if (two) variants = two;
  }
  if (variants.length === 1 && days < 1) return null;
  if (variants.length * Math.max(days, 1) > MAX_REMINDERS_PER_REQUEST) return null;

  const out: ReminderAction[] = [];
  for (const v of variants) {
    const a = extractReminderAction(v, now);
    // Si una de las partes no se entiende, no se crea la mitad: decide
    // el camino de siempre.
    if (!a?.dueAt) return null;
    if (days >= 1) {
      for (let k = 0; k < days; k++) {
        const at = new Date(a.dueAt);
        at.setDate(at.getDate() + k);
        out.push({ text: a.text, dueAt: at.toISOString() });
      }
    } else {
      out.push({ text: a.text, dueAt: a.dueAt, ...(a.repeat ? { repeat: a.repeat } : {}) });
    }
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
  return unique.length > 1 || days === 1 ? unique : null;
}

/** La confirmación: cada aviso con su cuándo, sin resumir de más. */
export function multiReminderText(
  saved: Array<{ text: string; when: string }>,
  failed: number,
  lang: Lang,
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
      ? `Done, I saved ${n} reminders${same ? `: “${saved[0]!.text}”` : ""}`
      : lang === "pt"
        ? `Pronto, guardei ${n} lembretes${same ? `: “${saved[0]!.text}”` : ""}`
        : `Listo, guardé ${n} recordatorios${same ? `: «${saved[0]!.text}»` : ""}`;
  const bad =
    failed === 0
      ? ""
      : lang === "en"
        ? `\n\n${failed} could not be saved. Ask me again for the ones missing from the list.`
        : lang === "pt"
          ? `\n\n${failed} não puderam ser guardados. Peça de novo os que faltam na lista.`
          : `\n\n${failed} no se pudieron guardar. Pídeme otra vez los que falten en la lista.`;
  return `${head}\n${lines.join("\n")}${bad}`;
}
