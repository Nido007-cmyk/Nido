/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * calendar.ts (respuestas al momento): fechas, fiestas y cuentas de días.
 * Solo aritmética de calendario: nada de esto necesita internet ni modelo.
 */
import { tr, type Lang } from "./text";

export const DAY_MS = 86_400_000;

export const DAYS: Record<Lang, string[]> = {
  es: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  pt: ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"],
};
export const MONTHS: Record<Lang, string[]> = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};
const MONTH_KEYS: Record<Lang, Record<string, number>> = {
  es: { enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5, julio: 6, agosto: 7, septiembre: 8, setiembre: 8, octubre: 9, noviembre: 10, diciembre: 11, ene: 0, feb: 1, mar: 2, abr: 3, jun: 5, jul: 6, ago: 7, sep: 8, sept: 8, oct: 9, nov: 10, dic: 11 },
  en: { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11, jan: 0, feb: 1, mar: 2, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 },
  pt: { janeiro: 0, fevereiro: 1, marco: 2, abril: 3, maio: 4, junho: 5, julho: 6, agosto: 7, setembro: 8, outubro: 9, novembro: 10, dezembro: 11, jan: 0, fev: 1, mar: 2, abr: 3, mai: 4, jun: 5, jul: 6, ago: 7, set: 8, out: 9, nov: 10, dez: 11 },
};
const WEEKDAY_KEYS: Record<Lang, Record<string, number>> = {
  es: { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 },
  en: { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 },
  pt: { domingo: 0, segunda: 1, "segunda-feira": 1, "segunda feira": 1, terca: 2, "terca-feira": 2, "terca feira": 2, quarta: 3, "quarta-feira": 3, "quarta feira": 3, quinta: 4, "quinta-feira": 4, "quinta feira": 4, sexta: 5, "sexta-feira": 5, "sexta feira": 5, sabado: 6 },
};

/** Medianoche local de ese día. */
export const day = (y: number, m: number, d: number): Date => new Date(y, m, d);
export const midnight = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Suma meses y se queda en el último día si el mes es más corto (31 de enero + 1 mes = 28 o 29 de febrero). */
export function addMonths(d: Date, n: number): Date {
  const first = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), last));
}

/** Días de calendario entre dos fechas (el cambio de horario no cuenta). */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY_MS);
}

export const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** ¿Existe esa fecha? (31 de febrero, no). */
function valid(y: number, m: number, d: number): boolean {
  const x = new Date(y, m, d);
  return x.getFullYear() === y && x.getMonth() === m && x.getDate() === d;
}

/** El número del día; en portugués el uno se dice «primeiro»: «1º de janeiro». */
const dayOne = (d: Date, lang: Lang): string => `${d.getDate()}${lang === "pt" && d.getDate() === 1 ? "º" : ""}`;
/** «viernes, 25 de diciembre de 2026» */
export function longDate(d: Date, lang: Lang, year = true): string {
  const w = DAYS[lang][d.getDay()];
  const m = MONTHS[lang][d.getMonth()];
  if (lang === "en") return `${w}, ${m} ${d.getDate()}${year ? `, ${d.getFullYear()}` : ""}`;
  return `${w}, ${dayOne(d, lang)} de ${m}${year ? ` de ${d.getFullYear()}` : ""}`;
}
/** «25 de diciembre de 2026», sin el día de la semana. */
export function shortDate(d: Date, lang: Lang, year = true): string {
  const m = MONTHS[lang][d.getMonth()];
  if (lang === "en") return `${m} ${d.getDate()}${year ? `, ${d.getFullYear()}` : ""}`;
  return `${dayOne(d, lang)} de ${m}${year ? ` de ${d.getFullYear()}` : ""}`;
}

const s = (n: number) => (n === 1 ? "" : "s");
export const nDays = (n: number, l: Lang): string => tr(l, `${n} día${s(n)}`, `${n} day${s(n)}`, `${n} dia${s(n)}`);
export const nWeeks = (n: number, l: Lang): string => tr(l, `${n} semana${s(n)}`, `${n} week${s(n)}`, `${n} semana${s(n)}`);
export const nMonths = (n: number, l: Lang): string => tr(l, n === 1 ? "1 mes" : `${n} meses`, `${n} month${s(n)}`, n === 1 ? "1 mês" : `${n} meses`);
export const nYears = (n: number, l: Lang): string => tr(l, `${n} año${s(n)}`, `${n} year${s(n)}`, `${n} ano${s(n)}`);
export const nHours = (n: number, l: Lang): string => tr(l, `${n} hora${s(n)}`, `${n} hour${s(n)}`, `${n} hora${s(n)}`);
export const nMinutes = (n: number, l: Lang): string => tr(l, `${n} minuto${s(n)}`, `${n} minute${s(n)}`, `${n} minuto${s(n)}`);

/** «a», «a y b», «a, b y c». */
export function joinAnd(parts: string[], l: Lang): string {
  if (parts.length < 2) return parts.join("");
  const y = tr(l, "y", "and", "e");
  return `${parts.slice(0, -1).join(", ")} ${y} ${parts[parts.length - 1]}`;
}

/** «faltan 3 días», «es mañana», «es hoy», «fue hace 3 días». */
export function away(d: Date, now: Date, l: Lang): string {
  const n = daysBetween(now, d);
  if (n === 0) return tr(l, "es hoy", "that's today", "é hoje");
  if (n === 1) return tr(l, "es mañana", "that's tomorrow", "é amanhã");
  if (n === -1) return tr(l, "fue ayer", "that was yesterday", "foi ontem");
  if (n > 1) return tr(l, `faltan ${nDays(n, l)}`, `${nDays(n, l)} from now`, `faltam ${nDays(n, l)}`);
  return tr(l, `fue hace ${nDays(-n, l)}`, `${nDays(-n, l)} ago`, `foi há ${nDays(-n, l)}`);
}

/** La misma cantidad de días dicha de otra forma: «19 semanas y 6 días», «2 años, 3 meses y 4 días». */
export function breakdown(from: Date, to: Date, l: Lang): string | null {
  const n = daysBetween(from, to);
  if (n < 14) return null;
  if (n < 70) {
    const w = Math.floor(n / 7);
    const r = n % 7;
    return joinAnd([nWeeks(w, l), ...(r ? [nDays(r, l)] : [])], l);
  }
  let months = (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth();
  if (addMonths(from, months) > to) months--;
  const rest = daysBetween(addMonths(from, months), to);
  const y = Math.floor(months / 12);
  const m = months % 12;
  return joinAnd([...(y ? [nYears(y, l)] : []), ...(m ? [nMonths(m, l)] : []), ...(rest ? [nDays(rest, l)] : [])], l);
}

// ───────────────────────── fiestas ─────────────────────────

/** Domingo de Pascua (calendario gregoriano, algoritmo de Meeus, Jones y Butcher). */
export function easter(y: number): Date {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const L = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * L) / 451);
  const n = h + L - 7 * m + 114;
  return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** El n-ésimo día de la semana de un mes; con n = -1, el último. */
export function nth(y: number, m: number, weekday: number, n: number): Date {
  if (n > 0) {
    const first = new Date(y, m, 1).getDay();
    return new Date(y, m, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
  }
  const last = new Date(y, m + 1, 0);
  return new Date(y, m, last.getDate() - ((last.getDay() - weekday + 7) % 7));
}

type Rule = (y: number) => Date;
interface RegionRule {
  regions: string[];
  rule: Rule;
  /** Cómo se dice la regla: «el segundo domingo de mayo». */
  said: Record<Lang, string>;
}
interface Holiday {
  key: string;
  names: Record<Lang, string[]>;
  label: Record<Lang, string>;
  rule?: Rule;
  /** Cuando cambia con el país. La primera es la de quien no dice región. */
  byRegion?: RegionRule[];
}

const fixed = (m: number, d: number): Rule => (y) => new Date(y, m, d);
const fromEaster = (n: number): Rule => (y) => addDays(easter(y), n);

const MOTHERS: RegionRule[] = [
  { regions: ["US", "CA", "PR", "CO", "PE", "EC", "CL", "CU", "VE", "HN", "UY", "BR", "IT", "DE", "AU", "CH", "AT", "BE", "NL", "DK", "FI", "JP", "IN", "PH", "ZA", "NZ"], rule: (y) => nth(y, 4, 0, 2), said: { es: "el segundo domingo de mayo", en: "the second Sunday of May", pt: "o segundo domingo de maio" } },
  { regions: ["MX", "GT", "SV"], rule: fixed(4, 10), said: { es: "siempre el 10 de mayo", en: "always May 10", pt: "sempre 10 de maio" } },
  { regions: ["ES", "PT", "MZ", "AO", "CV", "HU", "RO", "LT"], rule: (y) => nth(y, 4, 0, 1), said: { es: "el primer domingo de mayo", en: "the first Sunday of May", pt: "o primeiro domingo de maio" } },
  { regions: ["AR"], rule: (y) => nth(y, 9, 0, 3), said: { es: "el tercer domingo de octubre", en: "the third Sunday of October", pt: "o terceiro domingo de outubro" } },
  { regions: ["PY"], rule: fixed(4, 15), said: { es: "siempre el 15 de mayo", en: "always May 15", pt: "sempre 15 de maio" } },
  { regions: ["BO"], rule: fixed(4, 27), said: { es: "siempre el 27 de mayo", en: "always May 27", pt: "sempre 27 de maio" } },
  { regions: ["NI"], rule: fixed(4, 30), said: { es: "siempre el 30 de mayo", en: "always May 30", pt: "sempre 30 de maio" } },
  { regions: ["DO", "SE"], rule: (y) => nth(y, 4, 0, -1), said: { es: "el último domingo de mayo", en: "the last Sunday of May", pt: "o último domingo de maio" } },
  { regions: ["CR"], rule: fixed(7, 15), said: { es: "siempre el 15 de agosto", en: "always August 15", pt: "sempre 15 de agosto" } },
  { regions: ["PA"], rule: fixed(11, 8), said: { es: "siempre el 8 de diciembre", en: "always December 8", pt: "sempre 8 de dezembro" } },
  { regions: ["GB", "IE"], rule: fromEaster(-21), said: { es: "el cuarto domingo de Cuaresma", en: "the fourth Sunday of Lent", pt: "o quarto domingo da Quaresma" } },
];
const FATHERS: RegionRule[] = [
  { regions: ["US", "CA", "PR", "MX", "AR", "CO", "PE", "EC", "CL", "CU", "VE", "PA", "CR", "PY", "GB", "IE", "FR", "NL", "JP", "IN", "ZA", "PH"], rule: (y) => nth(y, 5, 0, 3), said: { es: "el tercer domingo de junio", en: "the third Sunday of June", pt: "o terceiro domingo de junho" } },
  { regions: ["ES", "PT", "BO", "HN", "IT", "MZ", "AO"], rule: fixed(2, 19), said: { es: "siempre el 19 de marzo", en: "always March 19", pt: "sempre 19 de março" } },
  { regions: ["BR"], rule: (y) => nth(y, 7, 0, 2), said: { es: "el segundo domingo de agosto", en: "the second Sunday of August", pt: "o segundo domingo de agosto" } },
  { regions: ["GT", "SV"], rule: fixed(5, 17), said: { es: "siempre el 17 de junio", en: "always June 17", pt: "sempre 17 de junho" } },
  { regions: ["NI"], rule: fixed(5, 23), said: { es: "siempre el 23 de junio", en: "always June 23", pt: "sempre 23 de junho" } },
  { regions: ["DO"], rule: (y) => nth(y, 6, 0, -1), said: { es: "el último domingo de julio", en: "the last Sunday of July", pt: "o último domingo de julho" } },
  { regions: ["UY"], rule: (y) => nth(y, 6, 0, 2), said: { es: "el segundo domingo de julio", en: "the second Sunday of July", pt: "o segundo domingo de julho" } },
  { regions: ["AU", "NZ"], rule: (y) => nth(y, 8, 0, 1), said: { es: "el primer domingo de septiembre", en: "the first Sunday of September", pt: "o primeiro domingo de setembro" } },
];
const THANKS: RegionRule[] = [
  { regions: ["US", "PR"], rule: (y) => nth(y, 10, 4, 4), said: { es: "el cuarto jueves de noviembre", en: "the fourth Thursday of November", pt: "a quarta quinta-feira de novembro" } },
  { regions: ["CA"], rule: (y) => nth(y, 9, 1, 2), said: { es: "el segundo lunes de octubre", en: "the second Monday of October", pt: "a segunda segunda-feira de outubro" } },
];
const LABOR: RegionRule[] = [
  { regions: ["ES", "MX", "AR", "CO", "PE", "CL", "BR", "PT", "EC", "VE", "GT", "SV", "HN", "NI", "CR", "PA", "DO", "CU", "UY", "PY", "BO", "IT", "FR", "DE"], rule: fixed(4, 1), said: { es: "siempre el 1 de mayo", en: "always May 1", pt: "sempre 1º de maio" } },
  { regions: ["US", "CA", "PR"], rule: (y) => nth(y, 8, 1, 1), said: { es: "el primer lunes de septiembre", en: "the first Monday of September", pt: "a primeira segunda-feira de setembro" } },
];
const INDEPENDENCE: RegionRule[] = [
  { regions: ["US", "PR"], rule: fixed(6, 4), said: { es: "siempre el 4 de julio", en: "always July 4", pt: "sempre 4 de julho" } },
  { regions: ["MX"], rule: fixed(8, 16), said: { es: "siempre el 16 de septiembre", en: "always September 16", pt: "sempre 16 de setembro" } },
  { regions: ["BR"], rule: fixed(8, 7), said: { es: "siempre el 7 de septiembre", en: "always September 7", pt: "sempre 7 de setembro" } },
  { regions: ["AR"], rule: fixed(6, 9), said: { es: "siempre el 9 de julio", en: "always July 9", pt: "sempre 9 de julho" } },
  { regions: ["CO"], rule: fixed(6, 20), said: { es: "siempre el 20 de julio", en: "always July 20", pt: "sempre 20 de julho" } },
  { regions: ["PE"], rule: fixed(6, 28), said: { es: "siempre el 28 de julio", en: "always July 28", pt: "sempre 28 de julho" } },
  { regions: ["CL"], rule: fixed(8, 18), said: { es: "siempre el 18 de septiembre", en: "always September 18", pt: "sempre 18 de setembro" } },
  { regions: ["VE"], rule: fixed(6, 5), said: { es: "siempre el 5 de julio", en: "always July 5", pt: "sempre 5 de julho" } },
  { regions: ["EC"], rule: fixed(7, 10), said: { es: "siempre el 10 de agosto", en: "always August 10", pt: "sempre 10 de agosto" } },
  { regions: ["BO"], rule: fixed(7, 6), said: { es: "siempre el 6 de agosto", en: "always August 6", pt: "sempre 6 de agosto" } },
  { regions: ["UY"], rule: fixed(7, 25), said: { es: "siempre el 25 de agosto", en: "always August 25", pt: "sempre 25 de agosto" } },
  { regions: ["PY"], rule: fixed(4, 15), said: { es: "el 14 y 15 de mayo", en: "May 14 and 15", pt: "14 e 15 de maio" } },
  { regions: ["GT", "SV", "HN", "NI", "CR"], rule: fixed(8, 15), said: { es: "siempre el 15 de septiembre", en: "always September 15", pt: "sempre 15 de setembro" } },
  { regions: ["PA"], rule: fixed(10, 28), said: { es: "siempre el 28 de noviembre", en: "always November 28", pt: "sempre 28 de novembro" } },
  { regions: ["DO"], rule: fixed(1, 27), said: { es: "siempre el 27 de febrero", en: "always February 27", pt: "sempre 27 de fevereiro" } },
];

const HOLIDAYS: Holiday[] = [
  { key: "christmas", names: { es: ["navidad", "la navidad", "dia de navidad"], en: ["christmas", "christmas day", "xmas"], pt: ["natal", "o natal", "dia de natal"] }, label: { es: "Navidad", en: "Christmas", pt: "O Natal" }, rule: fixed(11, 25) },
  { key: "christmasEve", names: { es: ["nochebuena", "la nochebuena"], en: ["christmas eve"], pt: ["vespera de natal", "a vespera de natal"] }, label: { es: "Nochebuena", en: "Christmas Eve", pt: "A véspera de Natal" }, rule: fixed(11, 24) },
  { key: "newYearEve", names: { es: ["nochevieja", "fin de ano", "la nochevieja", "el fin de ano", "ano viejo", "que acabe el ano", "que termine el ano", "acabar el ano", "el final del ano"], en: ["new years eve", "the end of the year", "end of the year", "year end"], pt: ["reveillon", "vespera de ano novo", "fim de ano", "o fim do ano", "fim do ano", "acabar o ano", "o reveillon"] }, label: { es: "Fin de año", en: "New Year's Eve", pt: "O Réveillon" }, rule: fixed(11, 31) },
  { key: "newYear", names: { es: ["ano nuevo", "el ano nuevo"], en: ["new year", "new years", "new years day", "the new year"], pt: ["ano novo", "o ano novo"] }, label: { es: "Año Nuevo", en: "New Year's Day", pt: "O Ano Novo" }, rule: fixed(0, 1) },
  { key: "kings", names: { es: ["reyes", "dia de reyes", "el dia de reyes", "los reyes magos", "reyes magos", "epifania"], en: ["three kings day", "epiphany"], pt: ["dia de reis", "o dia de reis"] }, label: { es: "El Día de Reyes", en: "Three Kings Day", pt: "O Dia de Reis" }, rule: fixed(0, 6) },
  { key: "valentine", names: { es: ["san valentin", "dia de san valentin", "el dia de san valentin", "el dia de los enamorados", "dia de los enamorados", "dia del amor y la amistad", "el dia del amor y la amistad"], en: ["valentines day", "valentines", "valentine day"], pt: ["valentines day", "dia de sao valentim"] }, label: { es: "San Valentín", en: "Valentine's Day", pt: "O Dia de São Valentim" }, rule: fixed(1, 14) },
  { key: "lovers", names: { es: [], en: [], pt: ["dia dos namorados", "o dia dos namorados"] }, label: { es: "Dia dos Namorados", en: "Dia dos Namorados", pt: "O Dia dos Namorados" }, rule: fixed(5, 12) },
  { key: "stPatrick", names: { es: ["san patricio", "dia de san patricio"], en: ["st patricks day", "saint patricks day", "st patricks"], pt: ["dia de sao patricio"] }, label: { es: "San Patricio", en: "St. Patrick's Day", pt: "O Dia de São Patrício" }, rule: fixed(2, 17) },
  { key: "children", names: { es: ["dia del nino", "el dia del nino"], en: [], pt: ["dia das criancas", "o dia das criancas"] }, label: { es: "El Día del Niño", en: "Children's Day", pt: "O Dia das Crianças" }, byRegion: [{ regions: ["MX", "US"], rule: fixed(3, 30), said: { es: "el 30 de abril en México", en: "April 30 in Mexico", pt: "30 de abril no México" } }, { regions: ["BR"], rule: fixed(9, 12), said: { es: "el 12 de octubre", en: "October 12", pt: "sempre 12 de outubro" } }] },
  { key: "halloween", names: { es: ["halloween", "noche de brujas", "la noche de brujas"], en: ["halloween"], pt: ["halloween", "dia das bruxas", "o dia das bruxas"] }, label: { es: "Halloween", en: "Halloween", pt: "O Halloween" }, rule: fixed(9, 31) },
  { key: "dead", names: { es: ["dia de muertos", "el dia de muertos", "dia de los muertos", "el dia de los muertos", "dia de los difuntos"], en: ["day of the dead", "the day of the dead"], pt: ["dia de finados", "finados", "o dia de finados"] }, label: { es: "El Día de Muertos", en: "The Day of the Dead", pt: "O Dia de Finados" }, rule: fixed(10, 2) },
  { key: "earth", names: { es: ["dia de la tierra", "el dia de la tierra"], en: ["earth day"], pt: ["dia da terra", "o dia da terra"] }, label: { es: "El Día de la Tierra", en: "Earth Day", pt: "O Dia da Terra" }, rule: fixed(3, 22) },
  { key: "women", names: { es: ["dia de la mujer", "el dia de la mujer"], en: ["womens day", "international womens day"], pt: ["dia da mulher", "o dia da mulher"] }, label: { es: "El Día de la Mujer", en: "International Women's Day", pt: "O Dia da Mulher" }, rule: fixed(2, 8) },
  { key: "cincoMayo", names: { es: ["cinco de mayo", "el cinco de mayo"], en: ["cinco de mayo"], pt: ["cinco de mayo"] }, label: { es: "El Cinco de Mayo", en: "Cinco de Mayo", pt: "O Cinco de Mayo" }, rule: fixed(4, 5) },
  { key: "guadalupe", names: { es: ["dia de la virgen", "dia de la virgen de guadalupe", "el dia de la virgen de guadalupe"], en: [], pt: [] }, label: { es: "El Día de la Virgen de Guadalupe", en: "Our Lady of Guadalupe", pt: "O Dia de Nossa Senhora de Guadalupe" }, rule: fixed(11, 12) },
  { key: "palm", names: { es: ["semana santa", "la semana santa", "domingo de ramos", "el domingo de ramos"], en: ["holy week", "palm sunday"], pt: ["semana santa", "a semana santa", "domingo de ramos", "o domingo de ramos"] }, label: { es: "El Domingo de Ramos, que abre la Semana Santa", en: "Palm Sunday, the start of Holy Week", pt: "O Domingo de Ramos, que abre a Semana Santa" }, rule: fromEaster(-7) },
  { key: "easter", names: { es: ["pascua", "domingo de pascua", "el domingo de pascua", "domingo de resurreccion"], en: ["easter", "easter sunday"], pt: ["pascoa", "a pascoa", "domingo de pascoa"] }, label: { es: "El Domingo de Pascua", en: "Easter", pt: "A Páscoa" }, rule: fromEaster(0) },
  { key: "goodFriday", names: { es: ["viernes santo", "el viernes santo"], en: ["good friday"], pt: ["sexta-feira santa", "sexta feira santa", "a sexta-feira santa"] }, label: { es: "El Viernes Santo", en: "Good Friday", pt: "A Sexta-feira Santa" }, rule: fromEaster(-2) },
  { key: "ashWednesday", names: { es: ["miercoles de ceniza", "el miercoles de ceniza", "la cuaresma", "cuaresma"], en: ["ash wednesday", "lent"], pt: ["quarta-feira de cinzas", "quarta feira de cinzas", "a quarta-feira de cinzas", "quaresma"] }, label: { es: "El Miércoles de Ceniza", en: "Ash Wednesday", pt: "A Quarta-feira de Cinzas" }, rule: fromEaster(-46) },
  { key: "carnival", names: { es: ["carnaval", "el carnaval", "los carnavales", "martes de carnaval"], en: ["carnival", "mardi gras", "fat tuesday"], pt: ["carnaval", "o carnaval"] }, label: { es: "El martes de Carnaval", en: "Mardi Gras", pt: "A terça-feira de Carnaval" }, rule: fromEaster(-47) },
  { key: "corpus", names: { es: ["corpus christi", "el corpus"], en: ["corpus christi"], pt: ["corpus christi"] }, label: { es: "Corpus Christi", en: "Corpus Christi", pt: "Corpus Christi" }, rule: fromEaster(60) },
  { key: "mothers", names: { es: ["dia de la madre", "el dia de la madre", "dia de las madres", "el dia de las madres", "dia de mama"], en: ["mothers day", "mother day"], pt: ["dia das maes", "o dia das maes", "dia da mae", "o dia da mae"] }, label: { es: "El Día de la Madre", en: "Mother's Day", pt: "O Dia das Mães" }, byRegion: MOTHERS },
  { key: "fathers", names: { es: ["dia del padre", "el dia del padre", "dia de los padres", "dia de papa"], en: ["fathers day", "father day"], pt: ["dia dos pais", "o dia dos pais", "dia do pai", "o dia do pai"] }, label: { es: "El Día del Padre", en: "Father's Day", pt: "O Dia dos Pais" }, byRegion: FATHERS },
  { key: "thanksgiving", names: { es: ["accion de gracias", "dia de accion de gracias", "el dia de accion de gracias", "thanksgiving"], en: ["thanksgiving", "thanksgiving day"], pt: ["acao de gracas", "dia de acao de gracas", "o dia de acao de gracas"] }, label: { es: "El Día de Acción de Gracias", en: "Thanksgiving", pt: "O Dia de Ação de Graças" }, byRegion: THANKS },
  { key: "blackFriday", names: { es: ["black friday", "viernes negro", "el viernes negro", "el black friday"], en: ["black friday"], pt: ["black friday", "a black friday"] }, label: { es: "El Black Friday", en: "Black Friday", pt: "A Black Friday" }, rule: (y) => addDays(nth(y, 10, 4, 4), 1) },
  { key: "labor", names: { es: ["dia del trabajo", "el dia del trabajo", "dia del trabajador", "el dia del trabajador"], en: ["labor day", "labour day"], pt: ["dia do trabalho", "o dia do trabalho", "dia do trabalhador", "o dia do trabalhador"] }, label: { es: "El Día del Trabajo", en: "Labor Day", pt: "O Dia do Trabalho" }, byRegion: LABOR },
  { key: "independence", names: { es: ["dia de la independencia", "el dia de la independencia"], en: ["independence day", "the 4th of july", "fourth of july", "4th of july", "the fourth of july"], pt: ["dia da independencia", "o dia da independencia"] }, label: { es: "El Día de la Independencia", en: "Independence Day", pt: "O Dia da Independência" }, byRegion: INDEPENDENCE },
  { key: "memorial", names: { es: ["memorial day"], en: ["memorial day"], pt: [] }, label: { es: "Memorial Day", en: "Memorial Day", pt: "Memorial Day" }, rule: (y) => nth(y, 4, 1, -1) },
  { key: "mlk", names: { es: ["dia de martin luther king"], en: ["mlk day", "martin luther king day", "martin luther king jr day"], pt: [] }, label: { es: "El día de Martin Luther King", en: "Martin Luther King Jr. Day", pt: "O dia de Martin Luther King" }, rule: (y) => nth(y, 0, 1, 3) },
  { key: "presidents", names: { es: ["dia de los presidentes"], en: ["presidents day", "president day"], pt: [] }, label: { es: "El Día de los Presidentes", en: "Presidents' Day", pt: "O Dia dos Presidentes" }, rule: (y) => nth(y, 1, 1, 3) },
  { key: "veterans", names: { es: ["dia de los veteranos"], en: ["veterans day"], pt: [] }, label: { es: "El Día de los Veteranos", en: "Veterans Day", pt: "O Dia dos Veteranos" }, rule: fixed(10, 11) },
  { key: "juneteenth", names: { es: ["juneteenth"], en: ["juneteenth"], pt: [] }, label: { es: "Juneteenth", en: "Juneteenth", pt: "Juneteenth" }, rule: fixed(5, 19) },
];

/** Busca una fiesta por su nombre en ese idioma (el texto ya viene sin acentos). */
export function findHoliday(name: string, lang: Lang): Holiday | null {
  const n = name.trim().replace(/^(?:el|la|los|las|the|o|a|os|as)\s+/, "");
  return HOLIDAYS.find((h) => h.names[lang].some((x) => x === name.trim() || x.replace(/^(?:el|la|los|las|the|o|a|os|as)\s+/, "") === n)) ?? null;
}

/** Los países de los que la tabla sabe alguna fiesta, como los dice la gente (sin acentos). */
const COUNTRY: Record<string, string> = {
  US: "estados unidos|eeuu|ee uu|usa|united states|us|the us|america|eua", MX: "mexico", BR: "brasil|brazil", VE: "venezuela", UY: "uruguay|uruguai", SV: "el salvador|salvador", PY: "paraguay|paraguai", PE: "peru",
  PA: "panama", NI: "nicaragua", HN: "honduras", GT: "guatemala", EC: "ecuador|equador", DO: "republica dominicana|dominican republic|dominicana", CR: "costa rica", CO: "colombia", CL: "chile", CA: "canada",
  BO: "bolivia", AR: "argentina", PT: "portugal", IT: "italia|italy", ES: "espana|spain|espanha", CU: "cuba", PR: "puerto rico|porto rico", GB: "reino unido|inglaterra|united kingdom|uk|england", IE: "irlanda|ireland",
  FR: "francia|france|franca", DE: "alemania|germany|alemanha", AU: "australia", NZ: "nueva zelanda|new zealand|nova zelandia", JP: "japon|japan|japao", IN: "india", PH: "filipinas|philippines", ZA: "sudafrica|south africa|africa do sul",
};

/** «el dia de las madres en mexico» → la fiesta y MX. */
export function holidayCountry(said: string, lang: Lang): { name: string; region: string } | null {
  const m = { es: /^(.+) (?:en|de) (?:el |la |los )?(.+)$/, en: /^(.+) in (?:the )?(.+)$/, pt: /^(.+) (?:em|no|na|nos|do|da|dos|de) (?:o |a |os )?(.+)$/ }[lang].exec(said);
  const region = m && Object.keys(COUNTRY).find((k) => COUNTRY[k].split("|").includes(m[2].trim()));
  return m && region ? { name: m[1], region } : null;
}

/** La regla que vale en esa región; sin región conocida, la primera de la lista. */
export function ruleFor(h: Holiday, region: string | null | undefined): { rule: Rule; said: Record<Lang, string> | null; known: boolean } {
  if (h.rule) return { rule: h.rule, said: null, known: true };
  const list = h.byRegion!;
  const mine = region ? list.find((r) => r.regions.includes(region)) : undefined;
  return { rule: (mine ?? list[0]).rule, said: (mine ?? list[0]).said, known: mine !== undefined };
}

/** Las fiestas de la tabla que caen ese día en esa región. */
export function holidaysOn(d: Date, region: string | null | undefined): Holiday[] {
  return HOLIDAYS.filter((h) => {
    const r = ruleFor(h, region);
    // Las que cambian con el país solo cuentan si se sabe la del suyo.
    return (h.rule || r.known) && daysBetween(r.rule(d.getFullYear()), d) === 0;
  });
}

export type { Holiday, RegionRule };

// ───────────────────────── leer una fecha ─────────────────────────

const ORD: Record<Lang, string> = {
  es: "(\\d{1,2}|primero)(?:ro|ero|o|°)?",
  en: "(\\d{1,2}|first)(?:st|nd|rd|th)?",
  pt: "(\\d{1,2}|primeiro)(?:o|º)?",
};
const monthAlt = (l: Lang) => Object.keys(MONTH_KEYS[l]).sort((a, b) => b.length - a.length).join("|");
const DAY_MONTH: Record<Lang, RegExp> = {
  es: new RegExp(`^(?:el |dia )*${ORD.es} (?:de )?(${monthAlt("es")})(?:,? (?:de |del )?(\\d{4}))?$`),
  en: new RegExp(`^(?:the )?${ORD.en} (?:of )?(${monthAlt("en")})(?:,? (?:of )?(\\d{4}))?$`),
  pt: new RegExp(`^(?:o |dia )*${ORD.pt} (?:de )?(${monthAlt("pt")})(?:,? (?:de )?(\\d{4}))?$`),
};
const MONTH_DAY: Record<Lang, RegExp> = {
  es: new RegExp(`^(${monthAlt("es")}) ${ORD.es}(?:,? (?:de |del )?(\\d{4}))?$`),
  en: new RegExp(`^(${monthAlt("en")}) (?:the )?${ORD.en}(?:,? (\\d{4}))?$`),
  pt: new RegExp(`^(${monthAlt("pt")}) ${ORD.pt}(?:,? (?:de )?(\\d{4}))?$`),
};
/** Países donde se escribe primero el mes: 12/25/2026. */
const MONTH_FIRST = new Set(["US", "PH", "PR"]);

export interface ReadDate {
  date: Date;
  /** Sin año escrito: la fecha es la de este año y quien llama decide si pasa al siguiente. */
  yearGiven: boolean;
  holiday?: Holiday;
}

/** Lee una fecha escrita como la escribe una persona. */
export function readDate(raw: string, now: Date, lang: Lang, region?: string | null): ReadDate | null {
  const t = raw.trim().replace(/[.,;:]+$/, "");
  const y0 = now.getFullYear();
  const rel: Record<string, number> = {
    hoy: 0, manana: 1, ayer: -1, anteayer: -2, antier: -2, "pasado manana": 2,
    today: 0, tomorrow: 1, yesterday: -1, "the day after tomorrow": 2, "the day before yesterday": -2,
    hoje: 0, amanha: 1, ontem: -1, anteontem: -2, "depois de amanha": 2,
  };
  if (t in rel) return { date: addDays(now, rel[t]), yearGiven: true };
  let m = DAY_MONTH[lang].exec(t);
  let d = 0;
  let mo = -1;
  let y: string | undefined;
  if (m) {
    d = /^\d/.test(m[1]) ? Number(m[1]) : 1;
    mo = MONTH_KEYS[lang][m[2]];
    y = m[3];
  } else if ((m = MONTH_DAY[lang].exec(t))) {
    mo = MONTH_KEYS[lang][m[1]];
    d = /^\d/.test(m[2]) ? Number(m[2]) : 1;
    y = m[3];
  } else if ((m = /^(?:el |the |o )?(\d{1,4})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/.exec(t))) {
    if (m[1].length === 4) {
      // 2026-12-25
      if (!m[3]) return null;
      y = m[1];
      mo = Number(m[2]) - 1;
      d = Number(m[3]);
    } else {
      const a = Number(m[1]);
      const b = Number(m[2]);
      const first = lang === "en" ? !region || MONTH_FIRST.has(region) : false;
      // Si una de las dos no puede ser mes, no hay duda.
      const monthIsA = a > 12 ? false : b > 12 ? true : first;
      mo = (monthIsA ? a : b) - 1;
      d = monthIsA ? b : a;
      y = m[3];
      if (y && y.length === 2) y = String(Number(y) + (Number(y) > (y0 % 100) + 20 ? 1900 : 2000));
    }
  } else {
    const h = /^(.*?)(?: (?:de |del |of |in |en |em )?(\d{4}))?$/.exec(t);
    const hol = h ? findHoliday(h[1], lang) : null;
    if (hol) {
      const year = h![2] ? Number(h![2]) : y0;
      return { date: ruleFor(hol, region).rule(year), yearGiven: Boolean(h![2]), holiday: hol };
    }
    const wd = /^(?:el |este |proximo |el proximo |on |this |next |a |na |no |proxima |a proxima |o proximo )*([a-z-]+(?: feira)?)(?: que viene| proximo| que vem)?$/.exec(t);
    const w = wd ? WEEKDAY_KEYS[lang][wd[1]] : undefined;
    if (w === undefined) return null;
    const delta = (w - now.getDay() + 7) % 7 || 7;
    return { date: addDays(now, delta), yearGiven: true };
  }
  const year = y ? Number(y) : y0;
  // El 29 de febrero sin año: el próximo que exista.
  if (!y && mo === 1 && d === 29) {
    let q = y0;
    while (!isLeap(q) || new Date(q, 1, 29) < midnight(now)) q++;
    return { date: new Date(q, 1, 29), yearGiven: true };
  }
  if (mo < 0 || mo > 11 || !valid(year, mo, d)) return null;
  return { date: new Date(year, mo, d), yearGiven: y !== undefined };
}

/** La próxima vez que llega esa fecha (hoy cuenta). */
export function nextOf(r: ReadDate, now: Date, region?: string | null): Date {
  if (r.yearGiven || r.date >= midnight(now)) return r.date;
  const y = r.date.getFullYear() + 1;
  return r.holiday ? ruleFor(r.holiday, region).rule(y) : new Date(y, r.date.getMonth(), r.date.getDate());
}
/** La última vez que pasó (hoy cuenta). */
export function lastOf(r: ReadDate, now: Date, region?: string | null): Date {
  if (r.yearGiven || r.date <= midnight(now)) return r.date;
  const y = r.date.getFullYear() - 1;
  return r.holiday ? ruleFor(r.holiday, region).rule(y) : new Date(y, r.date.getMonth(), r.date.getDate());
}

/** Semana ISO: número, año al que pertenece y lunes en que empieza. */
export function isoWeek(d: Date): { week: number; year: number; monday: Date } {
  const monday = addDays(d, -((d.getDay() + 6) % 7));
  const thursday = addDays(monday, 3);
  const jan4 = new Date(thursday.getFullYear(), 0, 4);
  const first = addDays(jan4, -((jan4.getDay() + 6) % 7));
  return { week: 1 + Math.round(daysBetween(first, monday) / 7), year: thursday.getFullYear(), monday };
}
