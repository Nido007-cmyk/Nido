/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * readPaper.ts: «Explícame este papel» sin modelo (2026-12-29).
 *
 * Del texto que el OCR saca de una carta salen, con reglas fijas, las fechas,
 * los importes, los teléfonos y de qué tipo de papel parece. Nada se inventa:
 * cada dato lleva la línea del papel de donde salió, y la pantalla la enseña.
 *
 * Lo que no está claro se dice en vez de elegir:
 *  - «03/04/2027» puede ser marzo o abril. Si el papel no lo aclara con otra
 *    fecha, salen las dos y la persona mira el papel.
 *  - «dentro de 30 días» se cuenta desde la fecha de la carta, si la carta la
 *    trae. Si no la trae, o son días hábiles, se enseña la frase sin calcular.
 *
 * Puro, sin dependencias: se prueba entero en Node.
 */

export type PaperLang = "es" | "en" | "pt";

export type PaperKind =
  | "court"
  | "eviction"
  | "immigration"
  | "tax"
  | "debt"
  | "benefits"
  | "medical"
  | "insurance"
  | "school"
  | "bank"
  | "bill"
  | "other";

export type DateRole = "due" | "appointment" | "issued" | "other";
export type AmountRole = "total" | "minimum" | "fee" | "other";

export interface CalendarDay {
  y: number;
  m: number; // 1 a 12
  d: number;
}

export interface PaperDate {
  role: DateRole;
  /** Una fecha; dos si el papel no deja claro qué es el día y qué el mes; ninguna si es un plazo sin calcular. */
  days: CalendarDay[];
  /** Minutos desde medianoche, si el papel dice la hora. */
  minutes: number | null;
  /** «dentro de 30 días»: cuántos, y si son hábiles. */
  within?: { days: number; business: boolean };
  /** El año no estaba escrito: lo puso NIDO. */
  yearGuessed?: boolean;
  line: number;
}

export interface PaperAmount {
  role: AmountRole;
  /** Tal como está en el papel. */
  text: string;
  value: number;
  /** Lo dice como total, y no solo «usted debe». Si hay varios, manda este. */
  strong?: boolean;
  line: number;
}

export interface PaperPhone {
  text: string;
  line: number;
}

export interface PaperReading {
  kind: PaperKind;
  /** La línea que más pesó para decir qué papel es. */
  kindLine: number | null;
  /** El idioma en que está escrito el papel. */
  lang: PaperLang;
  lines: string[];
  dates: PaperDate[];
  amounts: PaperAmount[];
  phones: PaperPhone[];
  /** Frases del papel que piden hacer algo, por su primera línea. */
  asks: { text: string; line: number }[];
  /** Se leyó tan poco que no conviene fiarse. */
  poor: boolean;
}

const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Las líneas con algo escrito, sin espacios de más. */
export function paperLines(text: string): string[] {
  return text
    .replace(/\r/g, "\n")
    .split(/\n+/)
    .map((l) => l.replace(/[\t\u00a0 ]+/g, " ").trim())
    // En la foto, «R$» sale a menudo «RS». Solo con céntimos detrás: «RS» también es un estado.
    .map((l) => l.replace(/(?<!\p{L})RS(?= ?\d[\d.]*,\d{2}(?!\d))/gu, "R$"))
    .filter((l) => /[\p{L}\d]/u.test(l));
}

// --------------------------------------------------------------- idioma

const LANG_WORDS: Record<PaperLang, ReadonlySet<string>> = {
  es: new Set("el la los las de del que en por para su usted con una este esta fecha pago debe si no antes carta cuenta al se por sus hasta saldo importe aviso factura favor llame cita".split(" ")),
  en: new Set("the of to and in for your you is are this that date payment must if not before letter account with from please pay by about ask balance due amount statement notice call our we have will be".split(" ")),
  pt: new Set("o a os as de do da dos das que em por para seu sua voce com uma este esta data pagamento deve se nao antes conta ate ao pelo pela vencimento valor fatura favor ligue consulta emissao".split(" ")),
};

export function paperLang(lines: readonly string[], fallback: PaperLang): PaperLang {
  const words = fold(lines.join(" ")).match(/\p{L}+/gu) ?? [];
  const score = { es: 0, en: 0, pt: 0 };
  for (const w of words) for (const l of ["es", "en", "pt"] as const) if (LANG_WORDS[l].has(w)) score[l]++;
  const best = (["es", "en", "pt"] as const).reduce((a, b) => (score[b] > score[a] ? b : a));
  const top = score[best];
  if (top < 3) return fallback;
  // Con empate entre lenguas parecidas manda la de la persona.
  return score[fallback] === top ? fallback : best;
}

// --------------------------------------------------------------- fechas

const MONTHS: Record<string, number> = {};
for (const [n, forms] of Object.entries({
  1: "january jan enero ene janeiro",
  2: "february feb febrero fevereiro fev",
  3: "march mar marzo marco",
  4: "april apr abril abr",
  5: "may mayo maio mai",
  6: "june jun junio junho",
  7: "july jul julio julho",
  8: "august aug agosto ago",
  9: "september sept sep septiembre setiembre setembro set",
  10: "october oct octubre outubro out",
  11: "november nov noviembre novembro",
  12: "december dec diciembre dic dezembro dez",
})) {
  for (const f of forms.split(" ")) MONTHS[f] = Number(n);
}
const MONTH = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");

/** «January 15, 2027», «Jan. 15th». */
const MONTH_DAY = new RegExp(`(?<![\\p{L}\\d])(${MONTH})\\.? (\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:,? (\\d{4})(?!\\d))?`, "gu");
/** «15 de enero de 2027», «15 enero 2027», «1º de março», «15-Jan-2027». */
const DAY_MONTH = new RegExp(`(?<![\\p{L}\\d])(\\d{1,2})(?:º|o|ro|er|st|nd|rd|th)?(?: de | of |[ -])(${MONTH})\\.?(?![\\p{L}])(?:(?:,? de |,? del |[ ,-]+)(\\d{4})(?!\\d))?`, "gu");
/** «el lunes 11», «Monday the 11th»: ni mes ni año, pero el día de la semana lo aclara. */
const WEEK: readonly string[] = ["domingo|sunday", "lunes|monday|segunda(?:-feira)?", "martes|tuesday|terca(?:-feira)?", "miercoles|wednesday|quarta(?:-feira)?", "jueves|thursday|quinta(?:-feira)?", "viernes|friday|sexta(?:-feira)?", "sabado|saturday"];
const WEEKDAY_DAY = new RegExp(`(?<![\\p{L}\\d])(${WEEK.join("|")}),? (?:the |dia )?(\\d{1,2})(?:st|nd|rd|th)?(?![\\p{L}\\d:.,/-]*\\d)(?! ?(?:a\\.?m|p\\.?m|h\\b|horas))`, "gu");
const ISO = /(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g;
const NUMERIC = /(?<![\d/.-])(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?![\d/-])/g;

interface RawDate {
  at: number;
  end: number;
  /** a, b: los dos primeros números de «03/04/2027», sin saber cuál es el mes. */
  pair?: [number, number];
  day?: CalendarDay;
  noYear?: boolean;
  y?: number;
  /** Solo el día del mes y el de la semana (0, domingo). */
  week?: { d: number; dow: number };
  /** La fecha sigue en la línea de abajo, hasta esta letra. */
  next?: number;
}

export function realDay(y: number, m: number, d: number): CalendarDay | null {
  if (m < 1 || m > 12 || d < 1 || y < 1900 || y > 2100) return null;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= last ? { y, m, d } : null;
}

function rawDates(line: string): RawDate[] {
  const s = fold(line);
  // fold no cambia el largo salvo en letras con tilde ya compuestas, que se quedan en una.
  const out: RawDate[] = [];
  const add = (r: RawDate) => {
    if (!out.some((o) => r.at < o.end && o.at < r.end)) out.push(r);
  };
  const named = (m: RegExpMatchArray, month: string, d: number, y: string | undefined) => {
    const mo = MONTHS[month]!;
    const at = m.index!;
    const end = at + m[0].length;
    if (y) {
      const day = realDay(Number(y), mo, d);
      if (day) add({ at, end, day });
    } else if (realDay(2028, mo, d)) {
      add({ at, end, noYear: true, day: { y: 0, m: mo, d } });
    }
  };
  for (const m of s.matchAll(ISO)) {
    const day = realDay(Number(m[1]), Number(m[2]), Number(m[3]));
    if (day) add({ at: m.index!, end: m.index! + m[0].length, day });
  }
  for (const m of s.matchAll(NUMERIC)) {
    const y = m[4]!.length === 2 ? 2000 + Number(m[4]) : Number(m[4]);
    const a = Number(m[1]);
    const b = Number(m[3]);
    if (realDay(y, a, b) || realDay(y, b, a)) add({ at: m.index!, end: m.index! + m[0].length, pair: [a, b], y });
  }
  for (const m of s.matchAll(DAY_MONTH)) named(m, m[2]!, Number(m[1]), m[3]);
  for (const m of s.matchAll(MONTH_DAY)) {
    // «may 10» en «you may 10…» no es una fecha; con año o a principio de frase sí.
    if (m[1] === "may" && !m[3] && /\byou $|\bwe $|\bit $/.test(s.slice(0, m.index))) continue;
    named(m, m[1]!, Number(m[2]), m[3]);
  }
  for (const m of s.matchAll(WEEKDAY_DAY)) {
    const d = Number(m[2]);
    const dow = WEEK.findIndex((w) => new RegExp(`^(?:${w})$`).test(m[1]!));
    if (d >= 1 && d <= 31) add({ at: m.index!, end: m.index! + m[0].length, week: { d, dow } });
  }
  return out.sort((x, y) => x.at - y.at);
}

/**
 * «…a más tardar el 10 de» y, debajo, «febrero de 2027»: el renglón parte la
 * fecha y ninguna de las dos líneas la tiene entera. En una foto pasa a menudo, y
 * lo que se perdía era la fecha límite. Se apunta en la línea donde empieza.
 */
function joinSplitDates(lines: readonly string[], raw: RawDate[][]): void {
  for (let i = 0; i + 1 < lines.length; i++) {
    const line = lines[i]!;
    // Un rótulo o una celda suelta no sigue abajo.
    if (line.split(" ").length < 4) continue;
    const cut = line.length + 1;
    const r = rawDates(`${line} ${lines[i + 1]!}`).find((d) => d.at < line.length && d.end > cut);
    if (!r || raw[i + 1]!.some((o) => o.at < r.end - cut)) continue;
    raw[i] = [...raw[i]!.filter((o) => o.end <= r.at), { ...r, end: line.length, next: r.end - cut }];
  }
}

/** ¿El papel escribe mes/día? Lo dicen sus propias fechas que solo se leen de una manera. */
function numericOrder(all: readonly RawDate[]): "mdy" | "dmy" | null {
  let mdy = 0;
  let dmy = 0;
  for (const r of all) {
    if (!r.pair) continue;
    if (r.pair[1] > 12) mdy++;
    if (r.pair[0] > 12) dmy++;
  }
  if (mdy > 0 && dmy === 0) return "mdy";
  if (dmy > 0 && mdy === 0) return "dmy";
  return null;
}

const TIME =
  /(?<![\d:$])(\d{1,2})(?:[:.h](\d{2}))?\s?(a\.? ?m\.?|p\.? ?m\.?)(?![\p{L}])|(?<![\d:$.,/])([01]?\d|2[0-3])(?::|h)([0-5]\d)(?![\d:])/iu;

/** «a las 6:30 de la tarde», «às 7 da noite», «at 6 in the evening»: sin a. m. ni p. m. */
const DAYPART =
  /(?<![\d:$.,/])(\d{1,2})(?:[:.h](\d{2}))?(?: ?(?:h|hs|hrs|horas))? (?:de la|del|da|do|in the|at) (madrugada|manana|manha|morning|mediodia|meio-dia|tarde|afternoon|noche|noite|evening|night)\b/;
/** «às 14 horas», «a las 9 h». */
const HOURS = /\b(?:a las?|as|at) (\d{1,2}) ?(?:h|hs|hrs|horas)\b/;
const NOON = /\b(?:(?:at|12|by) noon|al mediodia|ao meio-dia)\b/;

function dayPartTime(line: string): number | null {
  const s = fold(line);
  const m = DAYPART.exec(s);
  if (m) {
    const h = Number(m[1]);
    const min = Number(m[2] ?? 0);
    if (h > 23 || min > 59) return null;
    if (h > 12) return h * 60 + min;
    const part = m[3]!;
    // «Las 12 de la noche» y «las 2 de la noche» no dicen de qué día: no se elige.
    if (/^(?:noche|noite|evening|night)$/.test(part)) return h >= 5 && h <= 11 ? (h + 12) * 60 + min : null;
    if (/^(?:tarde|afternoon|mediodia|meio-dia)$/.test(part)) return ((h % 12) + 12) * 60 + min;
    return h === 12 ? null : h * 60 + min;
  }
  const exact = HOURS.exec(s);
  if (exact && Number(exact[1]) <= 23) return Number(exact[1]) * 60;
  return NOON.test(s) ? 720 : null;
}

export function timeIn(line: string): number | null {
  if (DAYPART.test(fold(line))) return dayPartTime(line);
  const m = TIME.exec(line);
  if (!m) return dayPartTime(line);
  if (m[3]) {
    const h = Number(m[1]);
    if (h < 1 || h > 12) return null;
    const min = Number(m[2] ?? 0);
    if (min > 59) return null;
    const pm = fold(m[3]).startsWith("p");
    return ((h % 12) + (pm ? 12 : 0)) * 60 + min;
  }
  return Number(m[4]) * 60 + Number(m[5]);
}

// Las señales van sin tildes: se comparan con fold().
const DUE =
  /\b(?:due|pay by|paid by|deadline|no later than|not later than|must (?:be )?(?:receive|respond|reply|appeal|return|submit|pay|file|vacate)\w*|(?:respond|reply|return|submit|appeal|enroll|renew|file|send|vacate|leave)(?: \w+){0,5} (?:by|before)|on or before|expires?|expiration|vence|vencimiento|vencimento|fecha limite|data limite|limite de pago|antes del?|antes de|a mas tardar|no mas tarde|hasta el|ultimo dia|plazo|prazo|ate o dia|ate|pagar ate|valido hasta|validade|fecha de pago|data de pagamento)\b|(?:^|\s)(?:by|para el|para o dia)$/;
const APPOINTMENT =
  /\b(?:appointment|hearing|court date|conference|meeting|interview|visit|scheduled|appear|cita|audiencia|reunion|junta|entrevista|consulta|comparecer|presentarse|reuniao|agendad[ao]|agendamento|comparecimento)\b/;
const ISSUED =
  /\b(?:date of (?:this )?(?:notice|letter)|notice date|letter date|statement date|invoice date|bill date|billing date|issued?(?: on| date)?|dated|mailed|fecha de (?:la carta|emision|la factura|expedicion|el aviso|este aviso|facturacion|corte)|fecha del (?:aviso|estado)|emitid[ao]|expedid[ao]|data de emissao|data da (?:carta|fatura))\b|^(?:date|fecha|data)\s*:?\s*$/;
const BIRTH = /\b(?:date of birth|birth ?date|dob|d\.o\.b|born|fecha de nacimiento|nacid[ao]|data de nascimento|nascid[ao])\b/;

/** El papel de una fecha o un importe, por lo que tiene escrito al lado. La señal más cercana manda. */
function nearest<R extends string>(before: string, after: string, table: readonly (readonly [R, RegExp])[]): R | null {
  let best: { role: R; far: number } | null = null;
  for (const [role, re] of table) {
    const g = new RegExp(re.source, "g" + re.flags.replace("g", ""));
    for (const m of before.matchAll(g)) {
      const far = before.length - (m.index! + m[0].length);
      if (!best || far < best.far) best = { role, far };
    }
  }
  if (best) return best.role;
  for (const [role, re] of table) {
    const m = re.exec(after);
    if (m && (!best || m.index < best.far)) best = { role, far: m.index };
  }
  return best?.role ?? null;
}

type DateCue = DateRole | "birth";
const DATE_CUES = [
  ["birth", BIRTH],
  ["issued", ISSUED],
  ["due", DUE],
  ["appointment", APPOINTMENT],
] as const satisfies readonly (readonly [DateCue, RegExp])[];

/** La señal con la que acaba una línea cortada («…antes del», «…due», «…su cita es el»). */
function endsWithCue(tail: string): DateCue | null {
  for (const [role, re] of DATE_CUES) {
    const last = [...tail.matchAll(new RegExp(re.source, "g" + re.flags.replace("g", "")))].at(-1);
    if (last && /^(?: (?:date|el|la|dia|o|a|no|on|is|es|e))*$/.test(tail.slice(last.index! + last[0].length))) return role;
  }
  return null;
}

/** El plazo contado: «within 30 days», «dentro de dos (2) semanas», «You have 20 calendar days to…». */
const WITHIN =
  /\b(?:within|in the next|dentro de|en (?:un plazo de|los (?:proximos|siguientes))|en (?:el )?plazo de|no prazo de|em ate|nos proximos|dentro do prazo de)(?: (?:the|los|las|os|next|proximos|siguientes))*(?: \p{L}+)? ?\(?(\d{1,3})\)? (calendar|business|working|dias|days|day|dia|weeks?|semanas?)\b(?: (days|habiles|laborables|uteis|naturales|corridos))?/u;
/** Sin «dentro de», hace falta que diga para qué: «20 días de vacaciones» no es un plazo. */
const HAVE =
  /\b(?:you (?:will |now )?have|(?:usted )?(?:tiene|tendra|cuenta con|dispone de)|(?:voce )?(?:tem|tera|dispoe de))(?: (?:un plazo de|um prazo de|only|solo|apenas|until|up to|hasta|ate))?(?: \p{L}+)? ?\(?(\d{1,3})\)? (calendar|business|working|dias|days|day|dia|weeks?|semanas?)\b(?: (days|habiles|laborables|uteis|naturales|corridos))? (?:to|from|after|para|desde|a partir|contad[oa]s|apos)\b/u;

export function addDays(c: CalendarDay, n: number): CalendarDay {
  const t = new Date(Date.UTC(c.y, c.m - 1, c.d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
const num = (c: CalendarDay): number => c.y * 10000 + c.m * 100 + c.d;

function readDates(lines: readonly string[], lang: PaperLang, today: CalendarDay): PaperDate[] {
  const raw = lines.map((l) => rawDates(l));
  joinSplitDates(lines, raw);
  const order = numericOrder(raw.flat());
  const out: (PaperDate & { cue: DateCue | null; week?: RawDate["week"] })[] = [];

  lines.forEach((line, i) => {
    const s = fold(line);
    const here = raw[i]!;
    here.forEach((r, k) => {
      const before = s.slice(k > 0 ? here[k - 1]!.end : 0, r.at).trimEnd();
      const after = s.slice(r.end, here[k + 1]?.at ?? s.length);
      let cue: DateCue | null = nearest<DateCue>(before, after, DATE_CUES);
      // La frase puede partirse justo antes de la fecha: «devuélvalo antes del» y, debajo, «8 de enero».
      if (!cue && i > 0 && k === 0 && !/[\p{L}\d]/u.test(before)) {
        const above = fold(lines[i - 1]!).trimEnd();
        const tail = above.slice((raw[i - 1]!.at(-1)?.end ?? 0)).split(" ").slice(-4).join(" ");
        cue = /[.:;!?]$/.test(above) ? null : endsWithCue(tail);
      }
      // El rótulo suele ir en la línea de arriba («Due date» y debajo la fecha).
      if (!cue && i > 0 && raw[i - 1]!.length === 0 && (before + after).trim().split(/\s+/).filter(Boolean).length <= 3) {
        const above = fold(lines[i - 1]!);
        if (above.split(" ").length <= 6) cue = nearest<DateCue>(above, "", DATE_CUES);
      }
      // En una casilla de la derecha, el rótulo acaba la línea de arriba y la fecha, la suya: «Due date» / «Account number 4471 Jan 23, 2027».
      if (!cue && i > 0 && raw[i - 1]!.length === 0 && r.end >= s.trimEnd().length) cue = endsWithCue(fold(lines[i - 1]!).trimEnd().split(" ").slice(-5).join(" "));
      // Una fecha suelta arriba del todo es la de la carta.
      if (!cue && i < Math.max(8, lines.length * 0.25) && s.replace(/[^\p{L}\d]/gu, "").length - (r.end - r.at) < 4) cue = "issued";
      // «…el 12 de enero a las» y, en la línea de abajo, «10:30 a. m.».
      const cutHere = i + 1 < lines.length && raw[i + 1]!.length === 0 && /^[,.]?\s*(?:a(?: las?)?|as|at)?$/.test(fold(s.slice(r.end)).trim());
      const below = (lines[i + 1] ?? "").slice(r.next ?? 0).trim().replace(/^(?:(?:a )?las? |[àa]s |at )/i, "");
      const startsWithTime = /^\d/.test(below) && (TIME.exec(below)?.index === 0 || DAYPART.exec(fold(below))?.index === 0);
      // «Date and time of appointment», debajo la fecha y debajo la hora, cada una al final de su línea.
      const boxed = cue === "appointment" && i > 0 && /\b(?:time|hora|horario)\b/.test(fold(lines[i - 1]!)) && raw[i + 1]?.length === 0 ? /(?:^|\s)\d{1,2}[:.h]\d{2}(?: ?[ap]\.? ?m\.?)?$/i.exec(below)?.[0] : undefined;
      const time = timeIn(line) ?? ((cutHere || r.next !== undefined) && startsWithTime ? timeIn(below) : boxed ? timeIn(boxed) : null);
      if (!cue && time !== null) cue = "appointment";
      let days: CalendarDay[] = [];
      if (r.pair) {
        const [a, b] = r.pair;
        const mdy = realDay(r.y!, a, b);
        const dmy = realDay(r.y!, b, a);
        if (order === "mdy" && mdy) days = [mdy];
        else if (order === "dmy" && dmy) days = [dmy];
        else days = [mdy, dmy].filter((x): x is CalendarDay => x !== null);
        if (days.length === 2 && num(days[0]!) === num(days[1]!)) days = [days[0]!];
        // Escrito en español o portugués, el día va primero; en inglés, el mes. Es lo más probable, no lo seguro: van las dos.
        if (days.length === 2 && lang !== "en") days.reverse();
      } else if (r.day) {
        days = [r.day];
      }
      out.push({ role: cue === null || cue === "birth" ? "other" : cue, cue, days, minutes: time, yearGuessed: r.noYear || r.week !== undefined, week: r.week, line: i });
    });
  });

  const issued = out.find((d) => d.cue === "issued" && d.days.length === 1 && !d.yearGuessed)?.days[0] ?? null;
  for (const d of out) {
    if (!d.yearGuessed) continue;
    if (d.week) {
      // «El lunes 11»: el primer día 11 que cae en lunes, desde la fecha de la carta (o desde hace una semana). Más allá de cuatro meses no se adivina.
      const { d: dom, dow } = d.week;
      const start = issued ?? addDays(today, -7);
      const hit = Array.from({ length: 120 }, (_, n) => addDays(start, n)).find((c) => c.d === dom && new Date(Date.UTC(c.y, c.m - 1, c.d)).getUTCDay() === dow);
      d.days = hit ? [hit] : [];
      continue;
    }
    const md = d.days[0]!;
    // Sin año: la primera vez que cae a partir de la fecha de la carta (o de hace dos meses).
    const from = issued ?? addDays(today, -60);
    const day = [from.y, from.y + 1, from.y + 2, from.y + 3].map((y) => realDay(y, md.m, md.d)).find((c) => c !== null && num(c) >= num(from));
    d.days = day ? [day] : [];
  }

  lines.forEach((line, i) => {
    // El plazo puede partirse entre dos líneas.
    const s = fold(line);
    const joined = `${s} ${fold(lines[i + 1] ?? "")}`;
    const m = WITHIN.exec(joined) ?? HAVE.exec(joined);
    if (!m || m.index >= s.length) return;
    const n = Number(m[1]) * (/^(?:week|semana)/.test(m[2]!) ? 7 : 1);
    if (n < 1 || n > 365) return;
    const business = /business|working|habiles|laborables|uteis/.test(m[0]);
    const base = !business && issued ? addDays(issued, n) : null;
    out.push({ role: "due", cue: "due", days: base ? [base] : [], minutes: null, within: { days: n, business }, line: i });
  });

  const seen = new Set<string>();
  return out
    .filter((d) => d.cue !== "birth" && (d.days.length > 0 || d.within))
    .filter((d) => {
      const key = d.days.length > 0 ? `${d.role}|${d.days.map(num).join("/")}` : `${d.role}|${d.within!.days}|${d.within!.business}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map(({ cue: _cue, week: _week, ...d }) => d);
}

// --------------------------------------------------------------- importes

const MONEY =
  /(?:US\$|R\$|MX\$|\$|€|£)\s?(\d{1,3}(?:[ .,]\d{3})+(?:[.,]\d{2})?|\d+(?:[.,]\d{2})?)(?![\d])|(?<![\d.,/-])(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d+(?:[.,]\d{2})?)\s?(?:€|USD|MXN|EUR|BRL|d[oó]lares|dollars|pesos|euros|reais)(?![\p{L}])/giu;

const TOTAL =
  /\b(?:total (?:amount )?(?:due|owed|balance)|(?:total )?amount (?:due|owed|you owe|payable)|balance due|total balance|new balance|current balance|please pay|pay this amount|you owe|past due(?: amount)?|total a pagar|importe (?:total|a pagar)|monto (?:total|a pagar|adeudado)|saldo (?:total|actual|a pagar|pendiente|vencido)|cantidad (?:a pagar|adeudada)|debe pagar|(?:patient|outstanding|remaining) balance|pago para no generar intereses|valor (?:total|a pagar)|total)\b/;
const STRONG_TOTAL = /\b(?:total|pago para no generar intereses|amount (?:due|payable)|balance due|new balance|(?:please )?pay this amount|importe a pagar|monto a pagar|cantidad a pagar|valor a pagar|saldo a pagar)\b/;
const MINIMUM = /\b(?:minimum(?: payment)?(?: due)?|pago minimo|minimo a pagar|pagamento minimo|valor minimo)\b/;
/** «Pago para no generar intereses» es lo que hay que pagar, no el interés. */
const FEE = /\b(?:late (?:fees?|charges?)|penalty|fees?|(?<!\b(?:avoid|without|no) )interest|recargo|cargo por|multa|(?<!\b(?:no generar|evitar|sin) )intereses|mora|comision|taxas?|(?<!\b(?:evitar|sem) (?:os )?)juros)\b/;
const AMOUNT_CUES = [
  ["minimum", MINIMUM],
  ["fee", FEE],
  ["total", TOTAL],
] as const satisfies readonly (readonly [AmountRole, RegExp])[];

export function moneyValue(text: string): number {
  const s = text.replace(/[^\d.,]/g, "");
  const dec = /[.,](\d{2})$/.exec(s);
  const whole = (dec ? s.slice(0, -3) : s).replace(/[.,]/g, "");
  return Number(whole || "0") + (dec ? Number(dec[1]) / 100 : 0);
}

const AMOUNT_ORDER: Record<AmountRole, number> = { total: 0, minimum: 1, fee: 2, other: 3 };

function readAmounts(lines: readonly string[]): PaperAmount[] {
  const out: PaperAmount[] = [];
  lines.forEach((line, i) => {
    const s = fold(line);
    const found = [...line.matchAll(MONEY)];
    found.forEach((m, k) => {
      const prev = found[k - 1];
      const before = s.slice(prev ? prev.index! + prev[0].length : 0, m.index!);
      const after = s.slice(m.index! + m[0].length, found[k + 1]?.index ?? s.length);
      let role = nearest<AmountRole>(before, after, AMOUNT_CUES);
      if (!role && found.length === 1 && before.trim() === "" && i > 0 && !MONEY_TEST.test(lines[i - 1]!)) {
        const above = fold(lines[i - 1]!);
        if (above.split(" ").length <= 6) role = nearest<AmountRole>(above, "", AMOUNT_CUES);
      }
      const near = `${before} ${before.trim() === "" && i > 0 ? fold(lines[i - 1]!) : ""}`;
      const strong = role === "total" && STRONG_TOTAL.test(near);
      out.push({ role: role ?? "other", text: m[0].trim(), value: moneyValue(m[0]), ...(strong ? { strong } : {}), line: i });
    });
  });
  const seen = new Set<string>();
  return out
    .sort((a, b) => AMOUNT_ORDER[a.role] - AMOUNT_ORDER[b.role] || Number(!!b.strong) - Number(!!a.strong) || a.line - b.line)
    .filter((a) => {
      const key = String(a.value);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
const MONEY_TEST = new RegExp(MONEY.source, "iu");

// --------------------------------------------------------------- teléfonos

const PHONE = /(?<![\d$.,/-])(?:\+?\d{1,3}[ .-]?)?(?:\(\d{2,3}\)|\d{3})[ .-]?\d{3,5}[ .-]\d{4}(?![\d-])/g;

/** Con su rótulo valen también los de nueve cifras y los de grupos de dos: «Teléfono 900 555 123». */
const LABELED_PHONE = /\b(?:tel(?:efonos?|efones?)?|phone|llame al|ligue para|call|whatsapp|celular)\b[ .:]{0,3}(\+?\d(?:[ .()-]?\d){7,12})(?!\d)/g;

function readPhones(lines: readonly string[]): PaperPhone[] {
  const out: PaperPhone[] = [];
  const seen = new Set<string>();
  lines.forEach((line, i) => {
    // El número de fax o de cuenta no es para llamar.
    const s = fold(line);
    const labeled = [...s.matchAll(LABELED_PHONE)].map((m) => ({ 0: line.slice(m.index! + m[0].length - m[1]!.length, m.index! + m[0].length), index: m.index! + m[0].length - m[1]!.length }));
    for (const m of [...line.matchAll(PHONE), ...(s.length === line.length ? labeled : [])]) {
      const before = s.slice(Math.max(0, m.index! - 24), m.index!);
      if (/\b(?:fax|account|acct|cuenta|conta|case|caso|ssn|id)\b[^\p{L}\d]*(?:no|num|number|numero)?[^\p{L}\d]*$/u.test(before)) continue;
      const digits = m[0].replace(/\D/g, "");
      if (seen.has(digits)) continue;
      seen.add(digits);
      out.push({ text: m[0].trim(), line: i });
    }
  });
  return out.slice(0, 4);
}

// --------------------------------------------------------------- qué papel es

/** Señales con su peso. Hacen falta 3 puntos: una palabra suelta no basta. */
const KINDS: readonly (readonly [Exclude<PaperKind, "other">, readonly (readonly [RegExp, number])[]])[] = [
  ["court", [
    [/\b(?:summons|subpoena|jury service|citatorio|cedula de notificacion|citacion judicial|intimacao|mandado)\b/, 3],
    [/\b(?:superior|district|municipal|justice|circuit|county) court\b|\bjuzgado\b|\btribunal\b|\bvara (?:civel|criminal|de familia)\b/, 2],
    [/\b(?:plaintiff|defendant|petitioner|respondent|demandante|demandad[ao]|autor|reu)\b/, 2],
    [/\b(?:hearing|court date|judge|audiencia|juez|juiz)\b/, 1],
    [/\bcase (?:no|number)\b|\bnumero de caso\b|\bprocesso n/, 1],
  ]],
  ["eviction", [
    [/\b(?:eviction|desalojo|despejo|notice to (?:quit|vacate)|pay (?:rent )?or (?:quit|vacate))\b/, 3],
    [/\b(?:landlord|tenant|casero|arrendador|inquilin[oa]|arrendatario|locador|locatario|senhorio)\b/, 1],
    [/\b(?:vacate|desocupar|terminat\w+ (?:of )?(?:your )?(?:lease|tenancy))\b/, 2],
    [/\b(?:rent|renta|alquiler|aluguel|lease)\b/, 1],
  ]],
  ["immigration", [
    [/\b(?:uscis|citizenship and immigration|immigration court|i-?797|notice of action|inmigracion|imigracao|biometrics?|biometricos)\b/, 3],
    [/\b(?:visa|green card|permanent resident|residen(?:te|cia) permanente|asylum|asilo|naturali[sz]ation|naturalizacion|alien (?:number|registration))\b/, 2],
  ]],
  ["tax", [
    [/\b(?:irs|internal revenue|department of revenue|hacienda|agencia tributaria|sat|receita federal|iptu|ipva)\b/, 3],
    [/\b(?:tax (?:return|year|due|refund)|taxes|impuestos?|imposto de renda|property tax(?:es)?|iptu|ipva|impuesto predial|predial|declaracion de (?:la )?renta)\b/, 2],
  ]],
  ["debt", [
    [/\b(?:debt collect\w+|attempt to collect a debt|cobranza extrajudicial|cobro de (?:una )?deuda)\b/, 3],
    // Un hospital o una luz que amenaza con pasar la cuenta a cobros sigue siendo una factura.
    [/\b(?:collection agency|agencia de cobranza|cobranza)\b/, 2],
    [/\b(?:creditor|acreedor|credor|past due|delinquent|deuda|divida|morosidad)\b/, 1],
  ]],
  ["benefits", [
    [/\b(?:snap|food stamps|medicaid|ahcccs|medi-?cal|tanf|wic|social security administration|cupones de (?:alimentos|comida)|bolsa familia|inss|seguro social)\b/, 3],
    [/\b(?:benefits?|beneficios?|eligibility|elegibilidad|recertification|renovacion de (?:sus )?beneficios)\b/, 1],
  ]],
  ["insurance", [
    [/\b(?:explanation of benefits|insurance (?:policy|claim|company)|poliza|apolice|aseguradora|seguradora|premium due|this is not a bill)\b/, 3],
    [/\b(?:insurance|coverage|deductible|copay|seguro|cobertura|deducible|claim number|sinistro)\b/, 1],
  ]],
  ["medical", [
    [/\b(?:hospital|clinic|clinica|medical center|centro medico|dental|dentist|dentista|posto de saude|laboratorio)\b/, 2],
    [/\b(?:patient|paciente|doctor|dr\.|medico|appointment with|referral|prescription|receta)\b/, 1],
    [/\b(?:appointment|cita|consulta)\b/, 1],
  ]],
  ["school", [
    [/\b(?:school|escuela|colegio|escola|school district|distrito escolar|elementary|kindergarten)\b/, 2],
    [/\b(?:students?|estudiantes?|alumn[oa]s?|alun[oa]s?|teacher|maestr[oa]|professor\w*|principal|director[a]?|parents?|padres|pais ou responsaveis|field trip|excursion|grade)\b/, 1],
  ]],
  ["bank", [
    [/\b(?:bank|banco|credit union|cooperativa de credito)\b/, 2],
    [/\b(?:checking|savings|account ending|credit card|tarjeta de credito|cartao de credito|cuenta de ahorros|estado de cuenta|overdraft|statement period|extrato)\b/, 1],
  ]],
  ["bill", [
    [/\b(?:electric\w*|power company|gas (?:company|bill)|water (?:bill|service)|internet service|utility|utilities|luz|energia|agua y saneamiento|telefon[oi]a?)\b/, 1],
    [/\b(?:bill|invoice|statement|factura|recibo|fatura|boleto|conta de)\b/, 2],
    [/\b(?:kwh|(?:no\.?|num\.?|numero) de servicio|periodo facturado|iluminacao publica|bandeira tarifaria|fornecimento de (?:energia|agua))\b/, 2],
    [/\bcompan(?:hia|ia) (?:de|del) (?:energia|electricidad|eletricidade|luz|agua|gas|saneamento)\b/, 2],
    [/\b(?:amount due|payment due|due date|total a pagar|vencimiento|vencimento|fecha limite de pago)\b/, 1],
  ]],
];

function readKind(lines: readonly string[]): { kind: PaperKind; line: number | null } {
  const folded = lines.map(fold);
  let best: { kind: PaperKind; score: number; line: number | null } = { kind: "other", score: 0, line: null };
  for (const [kind, cues] of KINDS) {
    let score = 0;
    let top = 0;
    let line: number | null = null;
    for (const [re, w] of cues) {
      const at = folded.findIndex((l) => re.test(l));
      if (at < 0) continue;
      score += w;
      if (w > top) {
        top = w;
        line = at;
      }
    }
    if (score > best.score) best = { kind, score, line };
  }
  return best.score >= 3 ? { kind: best.kind, line: best.line } : { kind: "other", line: null };
}

// --------------------------------------------------------------- qué piden

const ASK =
  /\b(?:you must|you need to|you (?:are )?hereby|you (?:will )?have \(?\d+|you are summoned|(?:usted )?tiene \(?\d+\)? (?:dias|semanas)|voce tem \(?\d+|you are required|you should|you have to|please (?!note|see page|keep)|must be (?:returned|received|paid|signed|submitted)|failure to|if you do not|if you don't|call (?:us|the)|return (?:this|the)|sign and|bring (?:this|your|a)|debe(?:ra)?(?:n)? |tiene que|es necesario|es obligatorio|favor de|por favor|si no (?:paga|responde|asiste|se presenta|recibimos|devuelve)|llame(?: al| a)|devuelva|entregue|presentese|comparezca|acuda|envie|firme|traiga|pague|deve(?:ra)? |e necessario|se nao|ligue|assine|devolva|entregue|compareca|traga)\b/;

/** Las frases del papel, con la línea en que empieza cada una. Una línea corta y suelta es una frase entera. */
export function paperSentences(lines: readonly string[]): { text: string; line: number }[] {
  const out: { text: string; line: number }[] = [];
  let cur = "";
  let from = 0;
  const flush = () => {
    const t = cur.trim();
    if (t) out.push({ text: t, line: from });
    cur = "";
  };
  lines.forEach((l, i) => {
    // Un rótulo («PAYMENT DUE», «Total: $80») no se pega a la frase de al lado.
    const label = !/[.!?;,]$/.test(l) && l.split(" ").length <= 5;
    const starts = /^[\p{Lu}\d•*¿¡-]/u.test(l);
    if (cur && starts && (label || cur.split(" ").length <= 5)) flush();
    for (const part of l.split(/(?<=[.!?])\s+(?=[\p{Lu}¿¡"«])/u)) {
      if (!cur) from = i;
      cur = cur ? `${cur} ${part}` : part;
      if (/[.!?]["»)]?$/.test(part) && !/\b(?:no|num|st|ave|dr|mr|mrs|ms|sr|sra|dra|inc|apt|ste)\.$/i.test(part)) flush();
    }
    if (label) flush();
  });
  flush();
  return out;
}

const MAX_ASKS = 4;
const MAX_ASK_CHARS = 320;

function readAsks(lines: readonly string[]): { text: string; line: number }[] {
  const all = paperSentences(lines).filter((s) => s.text.split(" ").length >= 4 && s.text.length <= MAX_ASK_CHARS && ASK.test(fold(s.text)));
  // Si hay de sobra, primero las que llevan fecha, importe o plazo.
  const weight = (t: string) => (rawDates(t).length > 0 || MONEY_TEST.test(t) || WITHIN.test(fold(t)) ? 1 : 0);
  return all
    .map((s, i) => ({ s, i, w: weight(s.text) }))
    .sort((a, b) => b.w - a.w || a.i - b.i)
    .slice(0, MAX_ASKS)
    .sort((a, b) => a.i - b.i)
    .map(({ s }) => s);
}

// --------------------------------------------------------------- todo junto

const ROLE_ORDER: Record<DateRole, number> = { due: 0, appointment: 1, issued: 2, other: 3 };

/** Lee un papel. `appLang` decide solo si el papel no da para saber su idioma. */
export function readPaper(text: string, appLang: PaperLang, now: Date): PaperReading {
  const lines = paperLines(text);
  const lang = paperLang(lines, appLang);
  const today: CalendarDay = { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
  const { kind, line } = readKind(lines);
  const dates = readDates(lines, lang, today).sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.line - b.line);
  const letters = (lines.join("").match(/\p{L}/gu) ?? []).length;
  const words = lines.join(" ").match(/\p{L}{3,}/gu) ?? [];
  return {
    kind,
    kindLine: line,
    lang,
    lines,
    dates,
    amounts: readAmounts(lines),
    phones: readPhones(lines),
    asks: readAsks(lines),
    poor: letters < 40 || words.length < 8,
  };
}

/** El importe que la carta pide, si se sabe cuál es: el total, o el único que hay. Con dos totales igual de claros, ninguno. */
export function mainAmount(r: PaperReading): PaperAmount | null {
  const totals = r.amounts.filter((a) => a.role === "total");
  if (totals.length > 0) {
    const strong = totals.filter((a) => a.strong);
    const pool = strong.length > 0 ? strong : totals;
    return pool.length === 1 ? pool[0]! : null;
  }
  return r.amounts.length === 1 && r.amounts[0]!.role !== "fee" ? r.amounts[0]! : null;
}

/** Las fechas a las que hay que llegar: plazos y citas, la más próxima primero. */
export function actionDates(r: PaperReading): PaperDate[] {
  const key = (d: PaperDate) => (d.days[0] ? num(d.days[0]) : Number.MAX_SAFE_INTEGER);
  return r.dates.filter((d) => d.role === "due" || d.role === "appointment").sort((a, b) => key(a) - key(b));
}

/** ¿Ya pasó? Con dos lecturas posibles, solo si pasaron las dos. */
export function isPast(d: PaperDate, now: Date): boolean {
  if (d.days.length === 0) return false;
  const today = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  return d.days.every((c) => num(c) < today);
}
