/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * dates.ts (respuestas al momento): preguntas de fechas y de edad.
 *
 * Todo sale del calendario del teléfono. Antes estas preguntas iban al
 * modelo, que no sabe qué día es: «¿qué fecha será en 45 días?» es una
 * suma, no una opinión.
 */
import {
  addDays, addMonths, away, breakdown, DAYS, daysBetween, findHoliday, holidayCountry, holidaysOn, isLeap, isoWeek, joinAnd, lastOf, longDate, midnight, MONTHS,
  nDays, nextOf, nHours, nMinutes, nMonths, nWeeks, nYears, readDate, ruleFor, shortDate, easter, type Holiday,
} from "./calendar";
import { clockLabel } from "./clock";
import { seasonAnswer } from "./seasons";
import { tr, type InstantCtx, type InstantHit, type Lang } from "./text";

type Match = (m: RegExpExecArray, ctx: InstantCtx, lang: Lang) => string | null;
export interface InstantRule {
  kind: string;
  re: Partial<Record<Lang, RegExp[]>>;
  run: Match;
}


function holidayAnswer(h: Holiday, year: number | null, ctx: InstantCtx, l: Lang): string {
  const { now, region } = ctx;
  if (h.key === "easter" && year === null) year = null;
  const pick = (rule: (y: number) => Date): Date => {
    if (year !== null) return rule(year);
    const d = rule(now.getFullYear());
    return d >= midnight(now) ? d : rule(now.getFullYear() + 1);
  };
  const r = ruleFor(h, region);
  const d = pick(r.rule);
  const past = d < midnight(now);
  const name = h.label[l];
  // «El Viernes Santo cae en viernes»: si el nombre ya trae el día, se calla.
  const dayInName = /viernes|domingo|martes|mi[eé]rcoles|friday|sunday|tuesday|wednesday|sexta|ter[cç]a|quarta/i.test(name);
  const fullDate = dayInName ? shortDate(d, l) : longDate(d, l);
  // En portugués el día lleva artículo: «cai na sexta-feira», «cai no domingo».
  const no = d.getDay() === 0 || d.getDay() === 6 ? "no" : "na";
  const verb = past ? tr(l, "cayó en", "was on", `caiu ${no}`) : tr(l, "cae en", "is on", `cai ${no}`);
  let out = `${name} ${dayInName && l === "es" ? (past ? "fue el" : "es el") : dayInName && l === "pt" ? (past ? "foi em" : "é em") : verb} ${fullDate} (${away(d, now, l)}).`;
  if (h.byRegion) {
    // La fecha depende del país: se dice la regla y, si no se sabe la región, las más preguntadas.
    out = `${name} ${verb} ${longDate(d, l)} (${away(d, now, l)})`;
    out += r.said ? tr(l, `: es ${r.said.es}`, `: it's ${r.said.en}`, `: é ${r.said.pt}`) : "";
    const others = h.byRegion.filter((x) => x.rule !== r.rule).slice(0, 2);
    const tail = others.map((o) => {
      const where = REGION_NAMES[o.regions[0]]?.[l] ?? o.regions[0];
      return `${where}, ${shortDate(pick(o.rule), l)}`;
    });
    out += tr(l, ". Cambia con el país: ", ". It changes by country: ", ". Muda conforme o país: ") + tail.join("; ") + ".";
    if (r.known) out = out.replace(tr(l, "Cambia con el país: ", "It changes by country: ", "Muda conforme o país: "), tr(l, "En otros países: ", "Elsewhere: ", "Em outros países: "));
  }
  return out;
}

const REGION_NAMES: Record<string, Record<Lang, string>> = {
  US: { es: "Estados Unidos", en: "United States", pt: "Estados Unidos" },
  MX: { es: "México", en: "Mexico", pt: "México" },
  ES: { es: "España", en: "Spain", pt: "Espanha" },
  BR: { es: "Brasil", en: "Brazil", pt: "Brasil" },
  CA: { es: "Canadá", en: "Canada", pt: "Canadá" },
  AR: { es: "Argentina", en: "Argentina", pt: "Argentina" },
};

function holyWeek(year: number, l: Lang, now: Date): string {
  const e = easter(year);
  const palm = addDays(e, -7);
  const thu = addDays(e, -3);
  const fri = addDays(e, -2);
  return tr(
    l,
    `En ${year} la Semana Santa va del domingo ${shortDate(palm, l, false)} al domingo ${shortDate(e, l, false)} (${away(palm, now, l)}). Jueves Santo es el ${shortDate(thu, l, false)}, Viernes Santo el ${shortDate(fri, l, false)} y el Domingo de Pascua el ${shortDate(e, l, false)}.`,
    `In ${year}, Holy Week runs from Sunday, ${shortDate(palm, l, false)} to Sunday, ${shortDate(e, l, false)} (${away(palm, now, l)}). Good Friday is ${shortDate(fri, l, false)} and Easter Sunday is ${shortDate(e, l, false)}.`,
    `Em ${year}, a Semana Santa vai de domingo, ${shortDate(palm, l, false)}, a domingo, ${shortDate(e, l, false)} (${away(palm, now, l)}). A Sexta-feira Santa é ${shortDate(fri, l, false)} e a Páscoa, ${shortDate(e, l, false)}.`,
  );
}

function ageAt(birth: Date, now: Date): { years: number; next: Date } {
  let years = now.getFullYear() - birth.getFullYear();
  const bday = (y: number) => {
    // Quien nació el 29 de febrero cumple el 28 cuando el año no es bisiesto.
    const last = new Date(y, birth.getMonth() + 1, 0).getDate();
    return new Date(y, birth.getMonth(), Math.min(birth.getDate(), last));
  };
  if (midnight(now) < bday(now.getFullYear())) years--;
  const next = midnight(now) <= bday(now.getFullYear()) ? bday(now.getFullYear()) : bday(now.getFullYear() + 1);
  return { years, next };
}

/** LE-2 (auditoría 2026-12-29): `mine`, la edad es la de quien pregunta: «si ya cumpliste», no «si ya cumplió». */
function ageAnswer(raw: string, ctx: InstantCtx, l: Lang, mine = false): string | null {
  const now = ctx.now;
  const t = raw.trim().replace(/[.,;:]+$/, "");
  const y = /^(?:el (?:ano )?|o ano |ano )?(\d{4})$/.exec(t);
  if (y) {
    const by = Number(y[1]);
    const n = now.getFullYear() - by;
    if (n < 0 || n > 125) return null;
    if (n === 0) return tr(l, "Menos de un año.", "Less than a year old.", "Menos de um ano.");
    if (mine)
      return tr(
        l,
        `Tienes ${n - 1} o ${n} años: ${n} si ya cumpliste este año, ${n - 1} si todavía no.`,
        `You're ${n - 1} or ${n} years old: ${n} if you've already had your birthday this year, ${n - 1} if not.`,
        `Você tem ${n - 1} ou ${n} anos: ${n} se já fez aniversário este ano, ${n - 1} se ainda não.`,
      );
    return tr(
      l,
      `Con el año ${by} son ${n - 1} o ${n} años: ${n} si ya cumplió este año, ${n - 1} si todavía no.`,
      `Born in ${by}: ${n - 1} or ${n} years old, ${n} if the birthday has already come this year and ${n - 1} if not.`,
      `Com o ano ${by} são ${n - 1} ou ${n} anos: ${n} se já fez aniversário este ano, ${n - 1} se ainda não.`,
    );
  }
  const r = readDate(t, now, l, ctx.region);
  if (!r || !r.yearGiven || r.holiday) return null;
  const n = daysBetween(r.date, now);
  if (n < 0 || n > 125 * 366) return null;
  const a = ageAt(r.date, now);
  const today = daysBetween(now, a.next) === 0;
  if (today)
    return tr(l, `${nYears(a.years, l)}, ${mine ? "y los cumples hoy" : "y los cumple hoy"}. ¡Felicidades!`, `${nYears(a.years, l)} old, and ${mine ? "your" : "the"} birthday is today. Happy birthday!`, `${nYears(a.years, l)}, e faz aniversário hoje. Parabéns!`);
  const left = daysBetween(now, a.next);
  if (mine)
    return tr(
      l,
      `Tienes ${nYears(a.years, l)}. El ${shortDate(a.next, l)} cumples ${a.years + 1} (faltan ${nDays(left, l)}).`,
      `You're ${nYears(a.years, l)} old. You turn ${a.years + 1} on ${shortDate(a.next, l)} (${nDays(left, l)} from now).`,
      `Você tem ${nYears(a.years, l)}. Em ${shortDate(a.next, l)} faz ${a.years + 1} (faltam ${nDays(left, l)}).`,
    );
  return tr(
    l,
    `${nYears(a.years, l)}. El ${shortDate(a.next, l)} serán ${a.years + 1} (faltan ${nDays(left, l)}).`,
    `${nYears(a.years, l)} old. Turning ${a.years + 1} on ${shortDate(a.next, l)} (${nDays(left, l)} from now).`,
    `${nYears(a.years, l)}. Em ${shortDate(a.next, l)} serão ${a.years + 1} (faltam ${nDays(left, l)}).`,
  );
}

const UNIT: Record<Lang, string> = {
  es: "(dias?|semanas?|mes(?:es)?|anos?)",
  en: "(days?|weeks?|months?|years?)",
  pt: "(dias?|semanas?|mes(?:es)?|anos?)",
};
function shift(now: Date, n: number, unit: string): Date | null {
  if (n > 40000) return null;
  if (/^(?:dia|day)/.test(unit)) return addDays(now, n);
  if (/^(?:semana|week)/.test(unit)) return addDays(now, n * 7);
  if (/^(?:mes|month)/.test(unit)) return n > 1200 && n > 0 ? null : addMonths(now, n);
  return Math.abs(n) > 200 ? null : addMonths(now, n * 12);
}
function said(n: number, unit: string, l: Lang): string {
  if (/^(?:dia|day)/.test(unit)) return nDays(n, l);
  if (/^(?:semana|week)/.test(unit)) return nWeeks(n, l);
  if (/^(?:mes|month)/.test(unit)) return nMonths(n, l);
  return nYears(n, l);
}

/** «a las 6», «a las 8 de la noche», «a las 17:30», «5 pm»: minutos desde medianoche. */
export function readClock(raw: string, now: Date): number | null {
  const t = raw.trim();
  if (/^(?:mediodia|el mediodia|noon|meio-dia|meio dia|o meio-dia)$/.test(t)) return 12 * 60;
  if (/^(?:medianoche|la medianoche|midnight|meia-noite|meia noite|a meia-noite)$/.test(t)) return 24 * 60;
  const m = /^(?:las? |as )?(\d{1,2})(?::(\d{2})|( y media| e meia)| y (\d{1,2})| e (\d{1,2}))?\s*(?:h|hs|horas?)?\s*(am|pm|a\.? ?m\.?|p\.? ?m\.?|de la manana|de la tarde|de la noche|de la madrugada|da manha|da tarde|da noite|da madrugada|in the morning|in the afternoon|in the evening|at night|oclock)?$/.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : m[3] ? 30 : Number(m[4] ?? m[5] ?? 0);
  if (h > 23 || min > 59) return null;
  const p = m[6] ?? "";
  if (/^p|tarde|noche|noite|afternoon|evening|night/.test(p)) {
    if (h < 12) h += 12;
  } else if (/^a|manana|manha|morning|madrugada/.test(p)) {
    if (h === 12) h = 0;
  } else if (h >= 1 && h <= 11) {
    // Sin decir mañana o tarde: la próxima vez que el reloj marque esa hora.
    const cur = now.getHours() * 60 + now.getMinutes();
    if (h * 60 + min <= cur) h += 12;
  }
  return h * 60 + min;
}

/** La hora como la escribe el teléfono (12 o 24 horas). */
export function clockText(minutes: number, l: Lang): string {
  return clockLabel(minutes, l);
}

function hoursMinutes(n: number, l: Lang): string {
  const h = Math.floor(n / 60);
  const m = n % 60;
  return joinAnd([...(h ? [nHours(h, l)] : []), ...(m || !h ? [nMinutes(m, l)] : [])], l);
}

const SEASON_ES = "(verano|invierno|otono|primavera)";
const SEASON_EN = "(summer|winter|spring|fall|autumn)";
const SEASON_PT = "(verao|inverno|outono|primavera)";
const ENDS = /termina|acaba|\bend|over/;

export const DATE_RULES: InstantRule[] = [
  // ── estaciones, año y feriados ──
  {
    kind: "season",
    re: {
      es: [new RegExp(`^(?:cuando|que dia|en que fecha|a que hora) (?:empieza|comienza|inicia|llega|entra|es|sera|termina|acaba) (?:el |la )?${SEASON_ES}(?: este ano)?$`), new RegExp(`^cuant[oa]s? (?:dias |tiempo )?(?:falta|faltan|queda|quedan) para (?:que (?:empiece|llegue|comience|termine|acabe) )?(?:el |la )?${SEASON_ES}$`)],
      en: [new RegExp(`^when (?:does|is|will|do) (?:the )?(?:first day of )?${SEASON_EN}(?: (?:start|begin|come|end|over|get here))?(?: this year)?$`), new RegExp(`^how (?:many days|long|much longer) (?:is it )?(?:until|till|to) (?:the )?(?:end of )?${SEASON_EN}(?: (?:starts|begins|ends))?$`)],
      pt: [new RegExp(`^(?:quando|que dia|em que data) (?:comeca|inicia|chega|e|sera|termina|acaba) (?:o |a )?${SEASON_PT}(?: este ano)?$`), new RegExp(`^quant[oa]s? (?:dias |tempo )?(?:falta|faltam) para (?:(?:comecar|chegar|terminar|acabar) )?(?:o |a )?${SEASON_PT}$`)],
    },
    run: (m, ctx, l) => seasonAnswer(m[1], ctx, l, !ENDS.test(m[0])),
  },
  {
    kind: "today",
    re: {
      es: [/^(?:(?:a |en )?que (?:dia|fecha) (?:estamos|tenemos)(?: hoy)?|a (?:cuantos?|como|que) estamos(?: hoy)?|(?:dime |cual es )?(?:la )?fecha(?: de hoy| actual))$/],
      en: [/^(?:what (?:day|date) (?:are we(?: on| at)?|do we have)(?: today)?|(?:tell me )?(?:todays|the) date(?: today)?)$/],
      pt: [/^(?:(?:em )?que (?:dia|data) (?:estamos|temos)(?: hoje)?|a quantos estamos(?: hoje)?|(?:me diga )?(?:a )?data (?:de hoje|atual))$/],
    },
    run: (_m, { now }, l) => tr(l, `Hoy es ${longDate(now, l)}.`, `Today is ${longDate(now, l)}.`, `Hoje é ${longDate(now, l)}.`),
  },
  {
    kind: "yearNow",
    re: {
      es: [/^(?:en )?(?:que|cual es el) (ano|mes) (?:es|estamos|es este|actual)(?: hoy| ahora)?$/],
      en: [/^(?:what|which) (year|month) (?:is (?:it|this)|are we in)(?: now)?$/, /^(?:whats|what is) (?:the )?(?:current )?(year|month)$/],
      pt: [/^(?:em )?que (ano|mes) (?:e|estamos|e este)(?: hoje| agora)?$/],
    },
    run: (m, { now }, l) => {
      const y = now.getFullYear();
      const mo = MONTHS[l][now.getMonth()];
      return m[1] === "mes" || m[1] === "month" ? tr(l, `Estamos en ${mo} de ${y}.`, `It's ${mo} ${y}.`, `Estamos em ${mo} de ${y}.`) : tr(l, `Estamos en ${y}.`, `It's ${y}.`, `Estamos em ${y}.`);
    },
  },
  {
    kind: "isHoliday",
    re: {
      es: [/^(hoy|manana|pasado manana) (?:es|hay|sera) (?:dia )?(?:un )?(?:feriado|festivo|fiesta|puente|no laborable)$/, /^(?:es|sera|hay) (?:dia )?(?:feriado|festivo|fiesta|puente) (hoy|manana|pasado manana)$/],
      en: [/^(?:is|will) (today|tomorrow)(?: be)? (?:a )?(?:public |bank |national |federal )?holiday$/, /^(?:is|will) it (?:be )?(?:a )?(?:public |bank |national |federal )?holiday (today|tomorrow)$/],
      pt: [/^(hoje|amanha|depois de amanha) (?:e|tem|sera) (?:um )?(?:feriado|ponto facultativo)$/, /^(?:e|tem|sera) feriado (hoje|amanha|depois de amanha)$/],
    },
    run: (m, ctx, l) => {
      const n = /pasado|depois/.test(m[1]) ? 2 : /manana|tomorrow|amanha/.test(m[1]) ? 1 : 0;
      const d = addDays(midnight(ctx.now), n);
      const names = holidaysOn(d, ctx.region).map((h) => h.label[l].replace(/^(?:El|La|O|A) /, ""));
      const lead = tr(l, ["Hoy", "Mañana", "Pasado mañana"][n], ["Today", "Tomorrow", "The day after tomorrow"][n], ["Hoje", "Amanhã", "Depois de amanhã"][n]);
      return names.length > 0
        ? tr(l, `${lead} es ${joinAnd(names, l)}. Que se trabaje o no depende del país y de cada empresa.`, `${lead} is ${joinAnd(names, l)}. Whether it's a day off depends on the country and the employer.`, `${lead} é ${joinAnd(names, l)}. Ser ou não dia de folga depende do país e de cada empresa.`)
        : tr(l, `${lead} no cae ninguna de las fiestas que conozco. Los feriados de cada estado o ciudad no los tengo: míralos en tu calendario.`, `None of the holidays I know falls ${lead.toLowerCase()}. I don't have state or city holidays: check your calendar.`, `${lead} não cai nenhuma das festas que conheço. Os feriados de cada estado ou cidade eu não tenho: veja no seu calendário.`);
    },
  },
  // ── mañana, ayer, un día de esta semana ──
  {
    kind: "dateRelative",
    re: {
      es: [/^(?:que (?:dia|fecha)(?: del mes)? (?:es|sera|seria|fue|era|cae)|(?:que|cual) (?:es|sera|fue) la fecha de|(?:que|a que) (?:dia|fecha) (?:estamos|estaremos|estabamos)) (manana|pasado manana|ayer|anteayer|antier)$/, /^(manana|pasado manana|ayer|anteayer|antier) (?:que (?:dia|fecha) (?:es|sera|fue|era))$/],
      en: [/^(?:what(?:s| is| was| will be)?(?: the)? (?:day|date)(?: of the month)?(?: is| was| will)?(?: it)?(?: be)?) (tomorrow|yesterday|the day after tomorrow|the day before yesterday)$/, /^what(?:s| is| was)? (tomorrow|yesterday)s date$/, /^(tomorrow|yesterday)s date$/],
      pt: [/^(?:que (?:dia|data)(?: do mes)? (?:e|sera|foi|era|cai)|qual (?:e|sera|foi) a data de) (amanha|depois de amanha|ontem|anteontem)$/],
    },
    run: (m, ctx, l) => {
      const r = readDate(m[1], ctx.now, l, ctx.region)!;
      const n = daysBetween(ctx.now, r.date);
      const name = m[1].replace("manana", "mañana").replace("amanha", "amanhã");
      const lead = name.charAt(0).toUpperCase() + name.slice(1);
      return tr(l, `${lead} ${n > 0 ? "es" : "fue"} ${longDate(r.date, l)}.`, `${lead.replace("The day", "The day")} ${n > 0 ? "is" : "was"} ${longDate(r.date, l)}.`, `${lead} ${n > 0 ? "é" : "foi"} ${longDate(r.date, l)}.`);
    },
  },
  {
    kind: "dateOfWeekday",
    re: {
      es: [/^(?:que (?:fecha|dia)(?: del mes)? (?:es|sera|cae|seria)|a que fecha (?:cae|es)|cual es la fecha del?) (?:el |este |proximo |el proximo )*(domingo|lunes|martes|miercoles|jueves|viernes|sabado)(?: que viene| proximo)?$/],
      en: [/^what(?:s| is)?(?: the)? date (?:is |of |for |on )?(?:this |next |the coming )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?: is)?$/],
      pt: [/^(?:que (?:data|dia)(?: do mes)? (?:e|sera|cai)|qual e a data d[ao]) (?:o |a |na |no |proximo |proxima )*(domingo|segunda(?:[- ]feira)?|terca(?:[- ]feira)?|quarta(?:[- ]feira)?|quinta(?:[- ]feira)?|sexta(?:[- ]feira)?|sabado)(?: que vem)?$/],
    },
    run: (m, ctx, l) => {
      const r = readDate(m[1], ctx.now, l, ctx.region);
      if (!r) return null;
      const name = DAYS[l][r.date.getDay()];
      return tr(l, `El próximo ${name} es ${shortDate(r.date, l)} (${away(r.date, ctx.now, l)}).`, `The next ${name} is ${shortDate(r.date, l)} (${away(r.date, ctx.now, l)}).`, `${r.date.getDay() === 0 || r.date.getDay() === 6 ? "O próximo" : "A próxima"} ${name} é ${shortDate(r.date, l)} (${away(r.date, ctx.now, l)}).`);
    },
  },
  // ── semana del año ──
  {
    kind: "weekOfYear",
    re: {
      es: [/^(?:en )?que (?:numero de )?semana(?: del ano)? (?:es|estamos|vamos|es hoy|es esta)(?: hoy)?$/, /^(?:que|cual es el) numero de (?:la )?semana(?: es| del ano)?(?: hoy)?$/, /^semana del ano$/],
      en: [/^what (?:week(?: number)?|number week)(?: of the year)?(?: is (?:it|this)| are we in)?(?: today)?$/, /^(?:whats |what is )?(?:the )?(?:current )?week number(?: is it| today)?$/],
      pt: [/^(?:em )?que (?:numero de )?semana(?: do ano)? (?:e|estamos|e hoje|e esta)(?: hoje)?$/, /^qual (?:e )?(?:o numero )?(?:d?a semana)(?: do ano)?(?: atual| hoje)?$/],
    },
    run: (_m, { now }, l) => {
      const w = isoWeek(now);
      const end = addDays(w.monday, 6);
      const left = daysBetween(now, new Date(now.getFullYear(), 11, 31));
      return tr(
        l,
        `Estamos en la semana ${w.week} de ${w.year}: del lunes ${shortDate(w.monday, l, false)} al domingo ${shortDate(end, l, false)}. ${left > 0 ? `Al año le quedan ${nDays(left, l)}.` : "Hoy se acaba el año."}`,
        `It's week ${w.week} of ${w.year}: Monday, ${shortDate(w.monday, l, false)} to Sunday, ${shortDate(end, l, false)}. ${left > 0 ? `${nDays(left, l)} left in the year.` : "The year ends today."}`,
        `Estamos na semana ${w.week} de ${w.year}: de segunda, ${shortDate(w.monday, l, false)}, a domingo, ${shortDate(end, l, false)}. ${left > 0 ? `Faltam ${nDays(left, l)} para o ano acabar.` : "O ano acaba hoje."}`,
      );
    },
  },
  {
    kind: "dayOfYear",
    re: {
      es: [/^(?:que|cual) (?:numero de )?dia del ano (?:es|es hoy|estamos)$/, /^cuantos dias (?:llevamos|van|han pasado)(?: del?| en) (?:este )?ano$/],
      en: [/^what day of the year is (?:it|today)$/, /^how many days (?:into the year are we|have passed this year)$/],
      pt: [/^que dia do ano (?:e|e hoje|estamos)$/, /^quantos dias (?:ja )?(?:passaram|se passaram)(?: do| neste) ano$/],
    },
    run: (_m, { now }, l) => {
      const n = daysBetween(new Date(now.getFullYear(), 0, 0), now);
      const total = isLeap(now.getFullYear()) ? 366 : 365;
      return tr(l, `Hoy es el día ${n} de ${total} de ${now.getFullYear()}. Quedan ${total - n}.`, `Today is day ${n} of ${total} in ${now.getFullYear()}. ${total - n} left.`, `Hoje é o dia ${n} de ${total} de ${now.getFullYear()}. Faltam ${total - n}.`);
    },
  },
  {
    kind: "leapYear",
    re: {
      es: [/^(?:es |sera |fue )?(?:el )?(?:ano )?(\d{4}) (?:es |sera |fue )?(?:un )?(?:ano )?bisiesto$/, /^(?:es|sera|fue) bisiesto (?:el )?(?:ano )?(\d{4}|este ano)$/, /^(este ano) es bisiesto$/, /^cuando es el (proximo) ano bisiesto$/, /^cual es el (proximo) ano bisiesto$/],
      en: [/^(?:is|was|will) (\d{4}|this year) (?:be )?a leap year$/, /^when is the (next) leap year$/, /^(?:is it a |is )(this year) a leap year$/],
      pt: [/^(?:o ano )?(\d{4}|este ano) (?:e|sera|foi) bissexto$/, /^(?:e|sera|foi) bissexto (?:o ano )?(\d{4}|este ano)$/, /^(?:quando|qual) e o (proximo) ano bissexto$/],
    },
    run: (m, { now }, l) => {
      const nxt = (y: number) => {
        let q = y;
        while (!isLeap(q)) q++;
        return q;
      };
      if (/^(?:proximo|next)$/.test(m[1])) {
        const q = nxt(now.getFullYear() + (isLeap(now.getFullYear()) ? 1 : 0));
        return tr(l, `El próximo año bisiesto es ${q}: febrero tendrá 29 días.`, `The next leap year is ${q}: February will have 29 days.`, `O próximo ano bissexto é ${q}: fevereiro terá 29 dias.`);
      }
      const y = /^\d/.test(m[1]) ? Number(m[1]) : now.getFullYear();
      if (isLeap(y)) return tr(l, `Sí, ${y} es bisiesto: febrero tiene 29 días y el año, 366.`, `Yes, ${y} is a leap year: February has 29 days and the year has 366.`, `Sim, ${y} é bissexto: fevereiro tem 29 dias e o ano, 366.`);
      return tr(l, `No, ${y} no es bisiesto. El siguiente es ${nxt(y)}.`, `No, ${y} isn't a leap year. The next one is ${nxt(y)}.`, `Não, ${y} não é bissexto. O próximo é ${nxt(y)}.`);
    },
  },
  {
    kind: "monthLength",
    re: {
      es: [new RegExp(`^cuantos dias (?:tiene|trae|hay en) (?:el mes de )?(${MONTHS.es.map((x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "")).join("|")}|este mes)(?: de(?:l)? (\\d{4})| este ano)?$`)],
      en: [new RegExp(`^how many days (?:does |are in |are there in |in )?(${MONTHS.en.map((x) => x.toLowerCase()).join("|")}|this month)(?: have)?(?: (?:of |in )?(\\d{4})| this year)?$`)],
      pt: [new RegExp(`^quantos dias (?:tem|ha em) (?:o mes de )?(${MONTHS.pt.map((x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "")).join("|")}|este mes)(?: de (\\d{4})| este ano)?$`)],
    },
    run: (m, { now }, l) => {
      const key = m[1];
      const idx = /mes$|month$/.test(key) ? now.getMonth() : MONTHS[l].findIndex((x) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") === key);
      const y = m[2] ? Number(m[2]) : now.getFullYear();
      const n = new Date(y, idx + 1, 0).getDate();
      const name = MONTHS[l][idx];
      const cap = name.charAt(0).toUpperCase() + name.slice(1);
      if (idx === 1) {
        return tr(l, `${cap} de ${y} tiene ${n} días${n === 29 ? ", porque es bisiesto" : ". En los bisiestos tiene 29"}.`, `${cap} ${y} has ${n} days${n === 29 ? ", because it's a leap year" : ". In leap years it has 29"}.`, `${cap} de ${y} tem ${n} dias${n === 29 ? ", porque é bissexto" : ". Nos anos bissextos tem 29"}.`);
      }
      return tr(l, `${cap} tiene ${n} días.`, `${cap} has ${n} days.`, `${cap} tem ${n} dias.`);
    },
  },
  // ── cuánto falta y cuánto ha pasado ──
  {
    kind: "untilUnits",
    re: {
      es: [/^(?:cuant[oa]s|cuantas) (semanas|meses|horas|anos) (?:quedan|faltan|hay) (?:para|hasta) (.+)$/, /^cuanto (?:tiempo )?(?:queda|falta) (?:para|hasta) (.+)$/],
      en: [/^how many (weeks|months|hours|years) (?:are (?:left )?|(?:is it )|left |do we have )?(?:until|till|til|to|before) (.+)$/, /^how (?:long|much time) (?:is it |is left |left |do we have |to go )?(?:until|till|til|to|before) (.+)$/],
      pt: [/^quant[oa]s (semanas|meses|horas|anos) faltam (?:para|ate) (.+)$/, /^quanto (?:tempo )?falta (?:para|ate) (.+)$/],
    },
    run: (m, ctx, l) => {
      const unit = m.length > 2 && m[2] !== undefined ? m[1] : null;
      const what = (unit ? m[2] : m[1]).trim();
      if (/^(?:mi|my|meu|minha) /.test(what)) return null; // Los cumpleaños propios los sabe la memoria.
      const clock = readClock(what.replace(/^(?:que sean|that its|que sejam|it is) /, ""), ctx.now);
      if (clock !== null && !/^\d{1,2}$/.test(what)) {
        const cur = ctx.now.getHours() * 60 + ctx.now.getMinutes();
        let n = clock - cur;
        const tomorrow = n <= 0;
        if (tomorrow) n += 24 * 60;
        const at = clockText(clock, l);
        return tr(l, `Faltan ${hoursMinutes(n, l)} para las ${at}${tomorrow ? " de mañana" : ""}.`, `${hoursMinutes(n, l)} until ${at}${tomorrow ? " tomorrow" : ""}.`, `Faltam ${hoursMinutes(n, l)} para as ${at}${tomorrow ? " de amanhã" : ""}.`).replace("Faltan 1 hora.", "Falta 1 hora.");
      }
      const r = readDate(what, ctx.now, l, ctx.region);
      if (!r) return null;
      const d = nextOf(r, ctx.now, ctx.region);
      const n = daysBetween(ctx.now, d);
      if (n < 0) return tr(l, `Esa fecha ya pasó: ${longDate(d, l)} ${away(d, ctx.now, l)}.`, `That date has passed: ${longDate(d, l)}, ${away(d, ctx.now, l)}.`, `Essa data já passou: ${longDate(d, l)} ${away(d, ctx.now, l)}.`);
      if (n < 2) return `${longDate(d, l).replace(/^./, (c) => c.toUpperCase())}: ${away(d, ctx.now, l)}.`;
      const b = breakdown(midnight(ctx.now), d, l);
      const label = r.holiday ? r.holiday.label[l] : tr(l, `el ${shortDate(d, l)}`, shortDate(d, l), `${shortDate(d, l)}`);
      const w = Math.floor(n / 7);
      const weeks = unit && /^(?:semanas|weeks)$/.test(unit) && w > 0 ? tr(l, ` ${w === 1 ? "Es" : "Son"} ${nWeeks(w, l)}${n % 7 ? ` y ${nDays(n % 7, l)}` : ""}.`, ` That's ${nWeeks(w, l)}${n % 7 ? ` and ${nDays(n % 7, l)}` : ""}.`, ` ${w === 1 ? "É" : "São"} ${nWeeks(w, l)}${n % 7 ? ` e ${nDays(n % 7, l)}` : ""}.`) : "";
      const hours = unit && /^(?:horas|hours)$/.test(unit) ? tr(l, ` Son unas ${n * 24 - ctx.now.getHours()} horas.`, ` That's about ${n * 24 - ctx.now.getHours()} hours.`, ` São umas ${n * 24 - ctx.now.getHours()} horas.`) : "";
      return tr(
        l,
        `Faltan ${nDays(n, l)}${b ? ` (${b})` : ""} para ${label.replace(/^El /, "el ")}: ${longDate(d, l)}.${weeks}${hours}`,
        `${nDays(n, l)}${b ? ` (${b})` : ""} until ${label}: ${longDate(d, l)}.${weeks}${hours}`,
        `Faltam ${nDays(n, l)}${b ? ` (${b})` : ""} para ${label.replace(/^O /, "o ").replace(/^A /, "a ")}: ${longDate(d, l)}.${weeks}${hours}`,
      );
    },
  },
  {
    kind: "since",
    re: {
      es: [/^(?:cuant[oa]s (?:dias|semanas|meses|anos)|cuanto(?: tiempo)?) (?:han pasado|ha pasado|pasaron|paso|hace|van|lleva|llevamos) (?:desde|del?) (?:el )?(.+?)(?: (?:hasta hoy|a hoy))?$/, /^hace cuant[oa]s? ?(?:dias|semanas|meses|anos|tiempo)? ?(?:fue|que fue|desde) (?:el )?(.+)$/],
      en: [/^how (?:many (?:days|weeks|months|years)|long)(?: has it been| have passed| ago was| has passed| is it)? (?:since |ago was )?(.+?)(?: until today| to today)?$/],
      pt: [/^(?:quant[oa]s (?:dias|semanas|meses|anos)|quanto tempo) (?:se )?(?:passaram|passou|faz|ha)(?: que)? (?:desde|de) (?:o )?(.+?)(?: ate hoje)?$/, /^ha quant[oa]s? (?:dias|semanas|meses|anos|tempo) foi (?:o )?(.+)$/],
    },
    run: (m, ctx, l) => {
      const r = readDate(m[1], ctx.now, l, ctx.region);
      if (!r) return null;
      const d = lastOf(r, ctx.now, ctx.region);
      const n = daysBetween(d, ctx.now);
      if (n <= 0) return null;
      const b = breakdown(d, midnight(ctx.now), l);
      return tr(l, `Desde el ${shortDate(d, l)} ${n === 1 ? "ha" : "han"} pasado ${nDays(n, l)}${b ? ` (${b})` : ""}.`, `${nDays(n, l)}${b ? ` (${b})` : ""} since ${shortDate(d, l)}.`, `Desde ${shortDate(d, l)} ${n === 1 ? "passou" : "passaram"} ${nDays(n, l)}${b ? ` (${b})` : ""}.`);
    },
  },
  {
    kind: "between",
    re: {
      es: [/^(?:cuant[oa]s (?:dias|semanas|meses|anos)|cuanto(?: tiempo)?) (?:hay|van|pasan|son) (?:entre|del?|desde) (?:el )?(.+?) (?:y|al?|hasta) (?:el )?(.+)$/],
      en: [/^how (?:many (?:days|weeks|months|years)|long) (?:are there |is it |are |is there )?(?:between|from) (.+?) (?:and|to|until|till) (.+)$/],
      pt: [/^(?:quant[oa]s (?:dias|semanas|meses|anos)|quanto tempo) (?:ha|tem|existem|sao) (?:entre|de|desde) (?:o )?(.+?) (?:e|a|ate) (?:o )?(.+)$/],
    },
    run: (m, ctx, l) => {
      const a = readDate(m[1], ctx.now, l, ctx.region);
      const b = readDate(m[2], ctx.now, l, ctx.region);
      if (!a || !b) return null;
      let from = a.date;
      let to = b.date;
      if (a.yearGiven !== b.yearGiven) {
        if (!a.yearGiven) from = new Date(to.getFullYear(), from.getMonth(), from.getDate());
        else to = new Date(from.getFullYear(), to.getMonth(), to.getDate());
      }
      if (to < from && !a.yearGiven && !b.yearGiven) to = new Date(to.getFullYear() + 1, to.getMonth(), to.getDate());
      if (to < from) [from, to] = [to, from];
      const n = daysBetween(from, to);
      const more = breakdown(from, to, l);
      const y = from.getFullYear() !== to.getFullYear();
      return tr(l, `Del ${shortDate(from, l, y)} al ${shortDate(to, l)} hay ${nDays(n, l)}${more ? ` (${more})` : ""}.`, `From ${shortDate(from, l, y)} to ${shortDate(to, l)} there ${n === 1 ? "is" : "are"} ${nDays(n, l)}${more ? ` (${more})` : ""}.`, `De ${shortDate(from, l, y)} a ${shortDate(to, l)} há ${nDays(n, l)}${more ? ` (${more})` : ""}.`);
    },
  },
  {
    kind: "dateIn",
    re: {
      es: [new RegExp(`^(?:que|cual) (?:dia|fecha)(?: es| sera| seria| cae| estaremos)* (?:en|dentro de|a|de aqui a) (\\d{1,5}) ${UNIT.es}$`), new RegExp(`^(?:en|dentro de) (\\d{1,5}) ${UNIT.es} (?:que|a que) (?:dia|fecha) (?:es|sera|seria|estaremos)$`)],
      en: [new RegExp(`^what(?:s| is| will)?(?: the)? (?:date|day)(?: is| will| would)*(?: it)?(?: be)? (?:in )?(\\d{1,5}) ${UNIT.en}(?: from (?:now|today))?$`), new RegExp(`^(\\d{1,5}) ${UNIT.en} from (?:now|today)$`)],
      pt: [new RegExp(`^(?:que|qual) (?:dia|data)(?: e| sera| seria| cai)* (?:em|daqui a|dentro de) (\\d{1,5}) ${UNIT.pt}$`), new RegExp(`^(?:em|daqui a|dentro de) (\\d{1,5}) ${UNIT.pt} (?:que|e que|sera que) (?:dia|data) (?:e|sera)$`)],
    },
    run: (m, { now }, l) => {
      const n = Number(m[1]);
      const d = shift(now, n, m[2]);
      if (!d) return null;
      return tr(l, `En ${said(n, m[2], l)} será ${longDate(d, l)}.`, `In ${said(n, m[2], l)} it will be ${longDate(d, l)}.`, `Em ${said(n, m[2], l)} será ${longDate(d, l)}.`);
    },
  },
  {
    kind: "dateAgo",
    re: {
      es: [new RegExp(`^(?:que|cual) (?:dia|fecha) (?:fue|era) (?:hace )(\\d{1,5}) ${UNIT.es}$`), new RegExp(`^hace (\\d{1,5}) ${UNIT.es} (?:que) (?:dia|fecha) (?:fue|era)$`)],
      en: [new RegExp(`^what(?: was| is)?(?: the)? (?:date|day)(?: was)?(?: it)? (\\d{1,5}) ${UNIT.en} ago$`)],
      pt: [new RegExp(`^(?:que|qual) (?:dia|data) (?:foi|era) (?:ha )(\\d{1,5}) ${UNIT.pt}(?: atras)?$`), new RegExp(`^(?:que|qual) (?:dia|data) (?:foi|era) (\\d{1,5}) ${UNIT.pt} atras$`)],
    },
    run: (m, { now }, l) => {
      const n = Number(m[1]);
      const d = shift(now, -n, m[2]);
      if (!d) return null;
      return tr(l, `Hace ${said(n, m[2], l)} fue ${longDate(d, l)}.`, `${said(n, m[2], l).replace(/^./, (c) => c.toUpperCase())} ago it was ${longDate(d, l)}.`, `Há ${said(n, m[2], l)} foi ${longDate(d, l)}.`);
    },
  },
  {
    kind: "timeIn",
    re: {
      es: [/^que hora (?:es|sera|seria) (?:en|dentro de) (\d{1,4}) (minutos?|horas?)$/],
      en: [/^what time (?:is it |will it be |would it be |is )?(?:in )?(\d{1,4}) (minutes?|hours?)(?: from now)?$/],
      pt: [/^que horas? (?:sao|serao|sera|e) (?:em|daqui a|dentro de) (\d{1,4}) (minutos?|horas?)$/],
    },
    run: (m, { now }, l) => {
      const n = Number(m[1]);
      const min = /^h/.test(m[2]) ? n * 60 : n;
      const d = new Date(now.getTime() + min * 60000);
      const at = clockText(d.getHours() * 60 + d.getMinutes(), l);
      const other = daysBetween(now, d);
      const dayTxt = other === 0 ? "" : tr(l, ` del ${longDate(d, l, false)}`, ` on ${longDate(d, l, false)}`, ` de ${longDate(d, l, false)}`);
      return tr(l, `En ${/^h/.test(m[2]) ? nHours(n, l) : nMinutes(n, l)} serán las ${at}${dayTxt}.`, `In ${/^h/.test(m[2]) ? nHours(n, l) : nMinutes(n, l)} it will be ${at}${dayTxt}.`, `Em ${/^h/.test(m[2]) ? nHours(n, l) : nMinutes(n, l)} serão ${at}${dayTxt}.`);
    },
  },
  // ── edad ──
  {
    kind: "age",
    re: {
      es: [/^(?:si )?naci (?:en |el )(.+?),? (?:cuantos anos tengo|que edad tengo|cuantos anos cumplo|que edad tendria)(?: hoy| ahora)?$/, /^(?:cuantos anos tengo|que edad tengo|cuantos anos cumplo|que edad tendria) si naci (?:en |el )(.+)$/, /^(?:cuantos anos|que edad) tiene (?:alguien|una persona|el|ella)?(?: que| si)? ?(?:nacio|nacid[oa]) (?:en |el )(.+)$/, /^(?:calcula|dime)(?: mi| la)? edad(?: si naci| de alguien que nacio| de alguien nacido)? (?:en |el )?(.+)$/],
      en: [/^(?:if )?i was born (?:in |on )(.+?),? how old am i(?: now| today)?$/, /^how old am i if i was born (?:in |on )(.+)$/, /^how old (?:is|would) (?:someone|a person|somebody|he|she)(?: be)?(?: who (?:was|is))?(?: if (?:he|she|they) (?:was|were))? born (?:in |on )(.+)$/],
      pt: [/^(?:se )?(?:eu )?nasci (?:em |no dia )(.+?),? (?:quantos anos (?:eu )?tenho|que idade (?:eu )?tenho|qual (?:e )?(?:a )?minha idade)$/, /^(?:quantos anos (?:eu )?tenho|que idade (?:eu )?tenho) se (?:eu )?nasci (?:em |no dia )(.+)$/, /^(?:quantos anos|que idade) tem (?:alguem|uma pessoa|quem)(?: que)? nasceu (?:em |no dia )(.+)$/],
    },
    run: (m, ctx, l) => ageAnswer(m[1], ctx, l, /\bnaci(?=\s)|\bi was born\b|\bnasci(?=\s)/.test(m[0])),
  },
  // ── fiestas ──
  {
    kind: "holyWeek",
    re: {
      es: [/^(?:cuando|que (?:dia|fecha)) (?:es|cae|empieza|sera) (?:la )?semana santa(?: (?:del?|en)? ?(\d{4}|este ano|proximo ano|ano que viene))?$/, /^(?:fecha de |fechas de )?semana santa(?: (?:del?|en)? ?(\d{4}))?$/],
      en: [/^when is holy week(?: (?:in )?(\d{4}|this year|next year))?$/],
      pt: [/^(?:quando|que dia) (?:e|cai|comeca|sera) (?:a )?semana santa(?: (?:de|em)? ?(\d{4}|este ano|ano que vem))?$/],
    },
    run: (m, { now }, l) => {
      const y0 = now.getFullYear();
      const y = m[1] && /^\d/.test(m[1]) ? Number(m[1]) : /proximo|que v|next/.test(m[1] ?? "") ? y0 + 1 : easter(y0) >= midnight(now) ? y0 : y0 + 1;
      return holyWeek(y, l, now);
    },
  },
  {
    kind: "holiday",
    re: {
      es: [/^(?:cuando|que (?:dia|fecha)(?: de la semana)?|en que (?:dia|fecha)) (?:es|cae|sera|fue|se celebra|se celebro|toca) (.+?)(?: (?:(?:del?|en)(?: ano)? )?(\d{4}|este ano|el proximo ano|proximo ano|(?:el )?ano que viene))?$/, /^cuando (?:cumple|celebran) (.+?)()$/],
      en: [/^(?:when(?:s| is| was)|what (?:day|date)(?: of the week)? (?:is|does|was)|on what day (?:is|does)) (.+?)(?: (?:fall|on|fall on))*(?: (?:(?:in |of )?(\d{4}|this year|next year)))?$/],
      pt: [/^(?:quando|que (?:dia|data)(?: da semana)?|em que (?:dia|data)) (?:e|cai|sera|foi|se comemora) (.+?)(?: (?:(?:de|em) )?(\d{4}|este ano|deste ano|(?:o )?ano que vem|proximo ano))?$/],
    },
    run: (m, ctx, l) => {
      // «El Día de las Madres en México»: la fecha de ese país, no la de aquí.
      const there = findHoliday(m[1], l) ? null : holidayCountry(m[1], l);
      const h = findHoliday(there ? there.name : m[1], l);
      if (!h || (there && h.byRegion && !ruleFor(h, there.region).known)) return null;
      const y0 = ctx.now.getFullYear();
      const y = m[2] ? (/^\d/.test(m[2]) ? Number(m[2]) : /proximo|que v|next/.test(m[2]) ? y0 + 1 : y0) : null;
      if (y !== null && (y < 1900 || y > 2200)) return null;
      return holidayAnswer(h, y, there ? { ...ctx, region: there.region } : ctx, l);
    },
  },
];

/** El próximo cambio de hora del huso del teléfono, buscado con sus propias reglas. */
export function nextClockChange(zone: string, from: number, offset: (z: string, at: number) => number | null): { at: number; delta: number } | null {
  const HOUR = 3_600_000;
  let t = from;
  let o = offset(zone, t);
  if (o === null) return null;
  for (let d = 0; d < 400; d++) {
    const n = t + 24 * HOUR;
    const o2 = offset(zone, n);
    if (o2 === null) return null;
    if (o2 !== o) {
      let lo = t;
      let hi = n;
      while (hi - lo > 60_000) {
        const mid = Math.floor((lo + hi) / 2);
        if (offset(zone, mid) === o) lo = mid;
        else hi = mid;
      }
      return { at: hi, delta: o2 - o };
    }
    t = n;
    o = o2;
  }
  return { at: 0, delta: 0 };
}

export function clockChangeAnswer(ctx: InstantCtx, l: Lang): string | null {
  if (!ctx.zone || !ctx.offset) return null;
  const c = nextClockChange(ctx.zone, ctx.now.getTime(), ctx.offset);
  if (!c) return null;
  const city = ctx.zone.split("/").pop()!.replace(/_/g, " ");
  if (c.at === 0) return tr(l, `Donde estás la hora no cambia: el huso de tu teléfono (${city}) no usa horario de verano.`, `Your clock doesn't change: your phone's time zone (${city}) doesn't use daylight saving time.`, `Onde você está a hora não muda: o fuso do seu telefone (${city}) não usa horário de verão.`);
  const off = ctx.offset(ctx.zone, c.at)!;
  const d = new Date(c.at + off * 60000);
  const local = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const ahead = c.delta > 0;
  const size = Math.abs(c.delta) === 60 ? tr(l, "una hora", "one hour", "uma hora") : nMinutes(Math.abs(c.delta), l);
  return tr(
    l,
    `El próximo cambio de hora es el ${longDate(local, l)} (${away(local, ctx.now, l)}): el reloj se ${ahead ? "adelanta" : "atrasa"} ${size}${ahead ? " y se duerme una hora menos" : ""}. Tu teléfono lo cambia solo.`,
    `The next clock change is ${longDate(local, l)} (${away(local, ctx.now, l)}): clocks go ${ahead ? "forward" : "back"} ${size}. Your phone changes by itself.`,
    `A próxima mudança de hora é ${longDate(local, l)} (${away(local, ctx.now, l)}): o relógio ${ahead ? "adianta" : "atrasa"} ${size}. O telefone muda sozinho.`,
  );
}

export type { InstantHit };
