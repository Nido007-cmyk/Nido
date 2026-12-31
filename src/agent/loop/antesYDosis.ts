/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * antesYDosis.ts (auditoría 2026-12-31, RE-10 a RE-13). El fichero es el MISMO
 * en el móvil y en la PC.
 *
 * El lector de recordatorios se quedaba con la fecha y tiraba lo que la mueve:
 * «dos días antes del 14 de febrero» se guardaba el 14, y «2 pastillas a las 8
 * y 1 a las 20» perdía la segunda toma, las dos veces contestando «Listo».
 * Aquí la frase se reescribe a la forma que el lector ya entiende.
 *
 * Puro: la misma frase y la misma hora dan siempre lo mismo.
 */
type Lang = "es" | "en" | "pt";
const L = "(?<![\\p{L}\\d])";
const R = "(?![\\p{L}\\d])";
const re = (src: string) => new RegExp(`${L}(?:${src})${R}`, "iu");
const fold = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const MONTHS: Record<Lang, string[]> = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};
const DAYS: Record<Lang, string> = {
  es: "domingo|lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado",
  en: "sunday|monday|tuesday|wednesday|thursday|friday|saturday",
  pt: "domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado",
};
const NUM: Record<string, number> = {
  un: 1, una: 1, um: 1, uma: 1, a: 1, an: 1, one: 1, dos: 2, two: 2, dois: 2, duas: 2, tres: 3, three: 3, cuatro: 4, four: 4, quatro: 4, cinco: 5, five: 5,
  seis: 6, six: 6, siete: 7, seven: 7, sete: 7, ocho: 8, eight: 8, oito: 8, nueve: 9, nine: 9, nove: 9, diez: 10, ten: 10, dez: 10, once: 11, onze: 11, eleven: 11, doce: 12, doze: 12, twelve: 12,
  quince: 15, fifteen: 15, quinze: 15, veinte: 20, twenty: 20, vinte: 20, treinta: 30, thirty: 30, trinta: 30, cuarenta: 40, forty: 40, quarenta: 40,
};
const N = `\\d{1,3}|${Object.keys(NUM).join("|")}|tr[êe]s`;
const num = (w: string): number => (/^\d/.test(w) ? parseInt(w, 10) : (NUM[fold(w)] ?? 0));

const plus = (d: Date, days: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
const sameDay = (y: number, m: number, d: number): Date | null => {
  const x = new Date(y, m, d);
  return x.getMonth() === m && x.getDate() === d ? x : null;
};
const TODAY: Record<Lang, string> = { es: "hoy", en: "today", pt: "hoje" };
function said(d: Date, lang: Lang, now: Date): string {
  if (d.getTime() === plus(now, 0).getTime()) return TODAY[lang];
  const m = MONTHS[lang][d.getMonth()]!;
  if (lang === "en") return `on ${m} ${d.getDate()} ${d.getFullYear()}`;
  return lang === "pt" ? `no dia ${d.getDate()} de ${m} de ${d.getFullYear()}` : `el ${d.getDate()} de ${m} de ${d.getFullYear()}`;
}

/** Una fecha escrita: «14 de febrero [de 2027]», «february 14», «el viernes», «navidad». */
const DATE: Record<Lang, string> = {
  es: `(?:d[ií]a\\s+)?\\d{1,2}\\s+de\\s+(?:${MONTHS.es.join("|")})(?:\\s+del?\\s+\\d{4})?|${DAYS.es}|navidad|a[ñn]o\\s+nuevo`,
  en: `(?:${MONTHS.en.join("|")})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)?\\s+of\\s+(?:${MONTHS.en.join("|")})|${DAYS.en}|christmas|new\\s+year'?s?(?:\\s+day)?`,
  pt: `(?:dia\\s+)?\\d{1,2}\\s+de\\s+(?:${MONTHS.pt.join("|")})(?:\\s+de\\s+\\d{4})?|(?:${DAYS.pt})(?:-feira)?|natal|ano\\s+novo`,
};
function readDate(text: string, lang: Lang, now: Date): Date | null {
  const f = fold(text);
  const today = plus(now, 0);
  const next = (m: number, d: number): Date | null => {
    for (let y = now.getFullYear(); y < now.getFullYear() + 5; y++) {
      const x = sameDay(y, m, d);
      if (x && x >= today) return x;
    }
    return null;
  };
  if (/navidad|christmas|natal/.test(f)) return next(11, 25);
  if (/ano nuevo|new year|ano novo/.test(f)) return next(0, 1);
  const month = MONTHS[lang].findIndex((m) => f.includes(fold(m)));
  if (month >= 0) {
    const year = /\b(\d{4})\b/.exec(f);
    const day = Number(/\b(\d{1,2})(?:st|nd|rd|th)?\b/.exec(f)?.[1] ?? 0);
    return year ? sameDay(Number(year[1]), month, day) : next(month, day);
  }
  const week = DAYS[lang].split("|").findIndex((d) => new RegExp(`^${d}`, "iu").test(text.trim()));
  return week < 0 ? null : plus(today, ((week - now.getDay() + 6) % 7) + 1);
}

/** «(el vuelo) del»: lo que hay entre «antes de» y la fecha. */
const EVENT: Record<Lang, string> = {
  es: `(?:(?<ev>(?:mi|la|el|su|una?)\\s+[^,.;]{2,40}?)\\s+)?(?:del?\\s+|el\\s+)?`,
  en: `(?:(?<ev>(?:my|the|his|her|a)\\s+[^,.;]{2,40}?)\\s+(?:on\\s+|of\\s+)?)?(?:on\\s+)?`,
  pt: `(?:(?<ev>(?:minha|meu|a|o|uma?)\\s+[^,.;]{2,40}?)\\s+)?(?:d[eoa]\\s+|n[oa]\\s+)?`,
};
/** Con la cantidad delante, lo que se celebra puede ir sin «mi» ni «el»: «una semana antes del cumpleaños de Ana el 20». */
const PARTY: Record<Lang, string> = {
  es: "(?<ev>\\p{L}[^,.;\\d]{2,40}?)\\s+(?:del?|el)\\s+",
  en: "(?<ev>\\p{L}[^,.;\\d]{2,40}?)\\s+on\\s+",
  pt: "(?<ev>\\p{L}[^,.;\\d]{2,40}?)\\s+(?:n[oa]|d[eoa])\\s+",
};
const UNIT = "d[ií]as?|days?|dias?|semanas?|weeks?|mes(?:es)?|months?|m[êe]s";
const SHIFTS: ReadonlyArray<readonly [Lang, 1 | -1, RegExp]> = (
  [
    ["es", `(?:(?:el\\s+|un\\s+)?(?<one>d[ií]a)|(?:la\\s+)?(?<eve>v[ií]spera)|(?<n>${N})\\s+(?<u>${UNIT}))`, "antes", "despu[ée]s", "de(?:l)?", "a\\s+m[áa]s\\s+tardar"],
    ["en", `(?:(?:the\\s+|a\\s+|one\\s+)?(?<one>day)|(?<n>${N})\\s+(?<u>${UNIT}))`, "before", "after", "", ""],
    ["pt", `(?:(?:n?o\\s+|um\\s+)?(?<one>dia)|(?:n?a\\s+)?(?<eve>v[ée]spera)|(?<n>${N})\\s+(?<u>${UNIT}))`, "antes", "depois", "d[eoa]", ""],
  ] as const
).flatMap(([lang, amount, before, after, of]) => {
  const link = of ? `\\s+${of}\\s+` : "\\s+";
  const tail = `${EVENT[lang]}(?<date>${DATE[lang]})`;
  const eve = lang === "en" ? [] : ([[lang, -1, re(`(?:n?[ao]\\s+|la\\s+)?(?<eve>v[ií]spera|v[ée]spera)\\s+d[eoa]l?\\s+${tail}`)]] as const);
  return [
    [lang, -1, re(`${amount}\\s+${before}${link}${tail}`)],
    [lang, 1, re(`${amount}\\s+${after}${link}${tail}`)],
    [lang, -1, re(`${amount}\\s+${before}${link}${PARTY[lang]}(?<date>${DATE[lang]})`)],
    [lang, 1, re(`${amount}\\s+${after}${link}${PARTY[lang]}(?<date>${DATE[lang]})`)],
    ...eve,
    // Sin cantidad: el día de antes, o el de después.
    [lang, -1, re(`${before}${link}${tail}`)],
    [lang, 1, re(`${after}${link}${tail}`)],
  ] as const;
});

function shiftDate(text: string, now: Date): string {
  for (const [lang, sign, rule] of SHIFTS) {
    const m = rule.exec(text);
    const g = m?.groups;
    if (!m || !g) continue;
    const base = readDate(g.date!, lang, now);
    if (!base) continue;
    const n = g.n ? num(g.n) : 1;
    if (n < 1) continue;
    const u = g.u ? fold(g.u) : "dia";
    let day: Date;
    if (/^(?:mes|month)/.test(u)) {
      const last = new Date(base.getFullYear(), base.getMonth() + sign * n + 1, 0).getDate();
      day = new Date(base.getFullYear(), base.getMonth() + sign * n, Math.min(base.getDate(), last));
    } else day = plus(base, sign * n * (/^(?:sem|week)/.test(u) ? 7 : 1));
    const head = text.slice(0, m.index).replace(/\s+(?:para|for|on|el|no|na)\s*$/iu, " ");
    const rest = text.slice(m.index + m[0].length);
    const event = g.ev?.trim().replace(/\s+(?:del?|d[oa]|of|on)$/iu, "") ?? "";
    const task = /\p{L}{3}/u.test(rest.replace(re("a\\s+las?|at|[àa]s|de\\s+la|ma[ñn]ana|tarde|noche|manh[ãa]|noite|am|pm|de"), " "));
    // «un día antes de mi cita del 8»: lo que se recuerda es la cita.
    const own = event && !task && !/\p{L}{3}/u.test(head.replace(ASKS, " "));
    return `${head}${said(day, lang, now)}${own ? ` ${event}` : ""}${rest}${event && !own ? ` (${event})` : ""}`.replace(/\s{2,}/g, " ");
  }
  return text;
}
const ASKS = /(?<!\p{L})(?:recu[ée]rda(?:me|nos)?|av[íi]sa(?:me|nos)?|remind|me|us|lembr\p{L}*|que|to|de|of|about|the|an?|un|una|el|la|recordatorio|reminder|lembrete|por favor|please)(?!\p{L})/giu;

const HOURS_ES = "una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce";
const HOURS_PT = "uma|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze";
const MARK = "(?:\\s*(?<mark>am|pm|a\\.\\s?m\\.?|p\\.\\s?m\\.?|de\\s+la\\s+(?:ma[ñn]ana|tarde|noche)|da\\s+(?:manh[ãa]|tarde|noite)))?";
const CLOCK_SHIFTS: ReadonlyArray<readonly [Lang, RegExp]> = [
  ["es", re(`(?:(?<n>${N})\\s+(?<u>minutos?|min|horas?)|(?<half>media)\\s+hora)\\s+antes\\s+de\\s+(?:(?<ev>(?:mi|la|el)\\s+[^,.;]{2,30}?)\\s+de\\s+)?las?\\s+(?<h>\\d{1,2}|${HOURS_ES})(?::(?<mm>\\d{2})|\\s+y\\s+(?<hm>media|cuarto))?${MARK}`)],
  ["en", re(`(?:(?<n>${N})\\s+(?<u>minutes?|mins?|hours?)|(?<half>half)\\s+an?\\s+hour)\\s+before\\s+(?:(?<ev>(?:my|the)\\s+[^,.;]{2,30}?)\\s+at\\s+)?(?<h>\\d{1,2})(?::(?<mm>\\d{2}))?${MARK}`)],
  ["pt", re(`(?:(?<n>${N})\\s+(?<u>minutos?|min|horas?)|(?<half>meia)\\s+hora)\\s+antes\\s+d(?:as?|e)\\s+(?:(?<ev>(?:minha|meu|consulta|reuni[ãa]o)[^,.;]{0,30}?)\\s+das?\\s+)?(?<h>\\d{1,2}|${HOURS_PT})(?::(?<mm>\\d{2})|h(?<mh>\\d{2})?|\\s+e\\s+(?<hm>meia))?${MARK}`)],
];
/** «30 minutos antes de las 8»: la hora ya restada, con su mañana o su tarde dicha. */
function shiftClock(text: string): string {
  for (const [lang, rule] of CLOCK_SHIFTS) {
    const m = rule.exec(text);
    const g = m?.groups;
    if (!m || !g) continue;
    let h = num(g.h!);
    if (h > 24) continue;
    const min = g.mm ? Number(g.mm) : g.mh ? Number(g.mh) : /media|meia/i.test(g.hm ?? "") ? 30 : g.hm ? 15 : 0;
    const mark = fold(g.mark ?? "");
    const late = /^p|tarde|noche|noite/.test(mark);
    const early = /^a|manana|manha/.test(mark);
    // Sin decirlo, de 1 a 7 es la tarde, como en todo el lector.
    if (late ? h < 12 : !early && h >= 1 && h < 8) h += 12;
    else if (early && h === 12) h = 0;
    const less = g.half ? 30 : num(g.n!) * (/^h/i.test(g.u!) ? 60 : 1);
    const at = (((h * 60 + min - less) % 1440) + 1440) % 1440;
    if (less < 1 || less >= 1440) continue;
    const H = Math.floor(at / 60);
    const clock = `${H % 12 === 0 ? 12 : H % 12}:${String(at % 60).padStart(2, "0")} ${H < 12 ? "am" : "pm"}`;
    const lead = lang === "en" ? "at" : lang === "pt" ? "às" : /^1:/.test(clock) ? "a la" : "a las";
    const [head, rest] = [text.slice(0, m.index), text.slice(m.index + m[0].length)];
    const task = /\p{L}{3}/u.test(`${head} ${rest}`.replace(ASKS, " "));
    return `${head}${lead} ${clock}${g.ev && !task ? ` ${g.ev.trim()}` : ""}${rest}${g.ev && task ? ` (${g.ev.trim()})` : ""}`;
  }
  return text;
}

/** «a más tardar el 10», «no later than», «terça que vem»: la fecha es esa. */
const PLAIN: ReadonlyArray<readonly [RegExp, string]> = [
  [re("(?:para\\s+)?a\\s+m[áa]s\\s+tardar\\s+(el|ma[ñn]ana|hoy)"), "$1"],
  [re("no\\s+later\\s+than\\s+(?:on\\s+)?"), "on "],
  [re(`((?:${DAYS.pt})(?:-feira)?)\\s+que\\s+vem`), "$1"],
];
/** A las 5, 6 o 7 y sin decir más, lo de antes de salir de casa es de la mañana. */
const MORNING =
  /(?<!\p{L})(?:desayun\p{L}*|levantar(?:me|nos|te|se)|despertar\p{L}*|(?:a|para)\s+la\s+escuela|al\s+(?:colegio|kinder|preescolar)|a\s+clases?|breakfast|get\s+up|wake\s+up|wake\s+the|to\s+school|to\s+daycare|caf[ée]\s+da\s+manh[ãa]|acordar|levantar(?:-me)?\s+(?:cedo|da\s+cama)|(?:para|pra|[àa])\s+(?:a\s+)?escola|(?:para|pra|na)\s+(?:a\s+)?creche)(?!\p{L})/iu;
const NOT_MORNING = /(?<!\p{L})(?:recog\p{L}*|buscar|traer|salida|reuni[óo]n|junta|obra|festival|pick\s+up|meeting|pegar|reuni[ãa]o|siesta|nap|soneca|tarde|noche|noite|evening|afternoon|night|tonight)(?!\p{L})/iu;
const BARE_HOUR = new RegExp(`${L}((?:a\\s+las|at|[àa]s)\\s+[4-7](?::\\d{2}|\\s+y\\s+(?:media|cuarto)|\\s+e\\s+meia)?)(?!\\s*(?:am|pm|a\\.|p\\.|h|:|\\d|de\\s+la|da\\s|in\\s+the|y\\s|e\\s|and\\s))${R}`, "iu");

/** La frase de un aviso con el «antes de», el «después de» y la mañana ya resueltos. */
export function plainBefore(text: string, now: Date): string {
  if (text.length > 400) return text;
  let out = PLAIN.reduce((t, [rule, to]) => t.replace(rule, to), text);
  out = shiftDate(shiftClock(out), now);
  // «2 pastillas a las 8 y 1 por la noche»: ese «por la noche» es de la segunda toma.
  out = out.replace(NIGHT_DOSE, "$2 $1 am");
  if (!MORNING.test(out) || NOT_MORNING.test(out)) return out;
  return out.replace(BARE_HOUR, (h: string) => `${h.replace(/\s+(?:y\s+media|e\s+meia)$/iu, ":30").replace(/\s+y\s+cuarto$/iu, ":15")} am`);
}

// ───────────── dosis distintas ─────────────

const QTY = `(?:\\d{1,4}(?:[.,]\\d{1,2})?|(?:una?|um[a]?|one|dos|two|dois|duas|tres|tr[êe]s|three|cuatro|four|quatro|cinco|five|media|half|meia|medio|meio)(?:\\s+(?:y\\s+media|and\\s+a\\s+half|e\\s+meia))?)`;
const CLOCK = `(?:\\d{1,2}(?::\\d{2}|\\s?h(?:\\d{2})?(?!\\p{L}))?|${HOURS_ES}|${HOURS_PT})(?:\\s*(?:am|pm|a\\.\\s?m\\.?|p\\.\\s?m\\.?)(?!\\p{L}))?(?:\\s+y\\s+media|\\s+e\\s+meia)?(?:\\s+(?:de|por|en)\\s+la\\s+(?:ma[ñn]ana|tarde|noche)|\\s+d[ae]\\s+(?:manh[ãa]|tarde|noite)|\\s+in\\s+the\\s+(?:morning|afternoon|evening)|\\s+at\\s+night)?`;
const AT = "(?:a\\s+las?|at|[àa]s?)";
const WORD = "(?!(?:y|e|and|a|at|às)(?!\\p{L}))\\p{L}[\\p{L}-]*";
/** «2 pastillas a las 8 y 1 a las 20», «1 a las 8, 2 a las 14 y 1 a las 20»: un aviso por toma, cada uno con su cantidad. */
const THING = `(${WORD}(?:\\s+${WORD}){0,5}?)`;
const FIRST_RE = new RegExp(`${L}(${QTY})\\s+${THING}\\s+(${AT}\\s+${CLOCK})${R}`, "iu");
const NEXT_RE = new RegExp(`^(?:\\s*,\\s*(?:(?:y|e|and)\\s+)?|\\s+(?:y|e|and)\\s+)(${QTY})(?:\\s+${THING})?\\s+(${AT}\\s+${CLOCK})${R}`, "iu");
const MAX_DOSES = 6;
/** La hora sin decir de una toma, seguida de otra «por la noche». */
const NIGHT_DOSE = new RegExp(`${L}(${AT}\\s+(?:[4-9]|1[01]))(\\s*,?\\s+(?:y|e|and)\\s+${QTY}(?:\\s+${WORD}){0,3}\\s+(?:(?:por|en)\\s+la\\s+noche|at\\s+night|[àa]\\s+noite))${R}`, "iu");
/** «la pastilla blanca a las 8 y la azul a las 20». */
const OTHER_RE = new RegExp(`${L}((?:la|el|las|los|a|o|as|os|the)\\s+${WORD}(?:\\s+${WORD}){0,4}?)\\s+(${AT}\\s+${CLOCK})\\s*,?\\s+(?:y|e|and)\\s+((?:la|el|las|los|a|o|as|os|the)\\s+${WORD}(?:\\s+${WORD}){0,3}?)\\s+(${AT}\\s+${CLOCK})${R}`, "iu");

const isOne = (q: string): boolean => /^(?:1|una?|uma?|one|media|half|meia|medio|meio)$/iu.test(q);
/** «1 pastillas» no: la palabra que se cuenta va con su cantidad. */
function counted(thing: string, was: string, now: string): string {
  if (isOne(was) === isOne(now)) return thing;
  return thing.replace(/^\p{L}+/u, (w) => {
    if (w.length < 4) return w;
    return isOne(now) ? w.replace(/(?<=[aeiou])s$|(?<=[^aeious])s$/iu, "") : /s$/iu.test(w) ? w : `${w}s`;
  });
}
/** Con una hora de 24, la otra también lo es: las 7 junto a las 19 son las de la mañana. */
function both24(a: string, b: string): [string, string] {
  const bare = (x: string) => /(?:^|\s)(\d{1,2})(?::\d{2})?$/.exec(x.trim());
  const [x, y] = [bare(a), bare(b)];
  if (!x || !y) return [a, b];
  const [p, q] = [Number(x[1]), Number(y[1])];
  return [q > 12 && p < 12 ? `${a} am` : a, p > 12 && q < 12 ? `${b} am` : b];
}

/** Una frase sencilla por toma de una pauta con cantidades distintas, o null. */
export function splitDoses(text: string): string[] | null {
  const m = FIRST_RE.exec(text);
  if (m) {
    const doses: Array<[string, string, string]> = [[m[1]!, m[2]!, m[3]!]];
    let end = m.index + m[0].length;
    for (let n = NEXT_RE.exec(text.slice(end)); n && doses.length < MAX_DOSES; n = NEXT_RE.exec(text.slice(end))) {
      const [q, thing] = doses[doses.length - 1]!;
      doses.push([n[1]!, n[2] ?? counted(thing, q, n[1]!), n[3]!]);
      end += n[0].length;
    }
    if (doses.length > 1) {
      const last = doses[doses.length - 1]!;
      return doses.map(([q, thing, at], i) => `${text.slice(0, m.index)}${q} ${thing} ${i < doses.length - 1 ? both24(at, last[2])[0] : both24(doses[0]![2], at)[1]}${text.slice(end)}`);
    }
  }
  const o = OTHER_RE.exec(text);
  if (!o) return null;
  const [head, tail] = [text.slice(0, o.index), text.slice(o.index + o[0].length)];
  const [t1, t2] = both24(o[2]!, o[4]!);
  return [`${head}${o[1]} ${t1}${tail}`, `${head}${o[3]} ${t2}${tail}`];
}
