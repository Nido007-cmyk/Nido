/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * calendar.ts: los días y los meses que nombra una frase, para compararla con
 * su traducción. Medido el 2026-12-29: «vuelva pasado mañana» salió «come back
 * next Tuesday», y «volte depois de amanhã», «come back tomorrow».
 *
 * Hay palabras que solo a veces son un día («mañana», «may», «segunda»). Por eso
 * salen dos listas: lo que la frase dice seguro (`must`) y lo que puede decir
 * (`may`). Solo se duda si algo seguro en una no cabe en la otra.
 */
import type { TalkLang } from "./translate";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

type Rule = [RegExp, string, "sure" | "maybe"];
const L = "(?<![\\p{L}])";
const R = "(?![\\p{L}])";
const sure = (re: string, id: string): Rule => [new RegExp(`${L}(?:${re})${R}`, "giu"), id, "sure"];
const maybe = (re: string, id: string): Rule => [new RegExp(`${L}(?:${re})${R}`, "giu"), id, "maybe"];
const each = (words: string, ids: string[]): Rule[] => words.split(" ").map((w, i) => sure(w, ids[i]!));

/** Van en orden: lo que ya encajó en una regla no cuenta para las siguientes. */
const RULES: Record<TalkLang, readonly Rule[]> = {
  es: [
    sure("pasado mañana", "day+2"),
    sure("antier|anteayer|antes de ayer", "day-2"),
    maybe("hoy (?:en|por) día", "today"),
    sure("hoy", "today"),
    maybe("(?:esta|este) (?:mañana|tarde|noche|mediodía)|ahora|anoche", "today"),
    maybe("anoche", "day-1"),
    sure("ayer", "day-1"),
    sure("mañana (?:por|en|a) la (?:mañana|tarde|noche)", "day+1"),
    [new RegExp(`${L}(?:(?:por|en|de|a|toda|todas) (?:la|las) mañanas?|(?:cada|una|la|media) mañana|mañanas)${R}`, "giu"), "", "maybe"],
    sure("mañana", "day+1"),
    ...each("lunes martes miércoles jueves viernes sábados? domingos?", DAYS),
    ...each("enero febrero marzo abril mayo junio julio agosto sep?tiembre octubre noviembre diciembre", MONTHS),
  ],
  en: [
    sure("(?:the )?day after tomorrow|in (?:two|2) days", "day+2"),
    sure("(?:the )?day before yesterday", "day-2"),
    sure("today|tonight", "today"),
    maybe("this (?:morning|afternoon|evening)|now", "today"),
    maybe("last night", "day-1"),
    sure("yesterday", "day-1"),
    sure("tomorrow", "day+1"),
    ...each("mondays? tuesdays? wednesdays? thursdays? fridays? saturdays? sundays?", DAYS),
    ...each("january february march april", MONTHS).filter((r) => r[1] !== "mar"),
    // «March» y «may» también son un verbo: seguros solo con un «in», un «on» o un día al lado.
    sure("(?<=(?:in|of|by|until|since|on|last|next) )march|march(?= \\d)", "mar"),
    maybe("march", "mar"),
    sure("(?<=(?:in|of|by|until|since|on|last|next) )may|may(?= \\d)", "may"),
    maybe("may", "may"),
    ...each("june july august september october november december", MONTHS.slice(5)),
  ],
  pt: [
    sure("depois de amanhã", "day+2"),
    sure("anteontem|antes de ontem", "day-2"),
    maybe("hoje em dia", "today"),
    sure("hoje", "today"),
    maybe("(?:esta|nesta|essa|nessa) (?:manhã|tarde|noite)|agora", "today"),
    sure("ontem", "day-1"),
    sure("amanhã", "day+1"),
    ...each("segundas?.feiras? terças?.feiras? quartas?.feiras? quintas?.feiras? sextas?.feiras? sábados? domingos?", DAYS),
    ...["segundas?", "terças?", "quartas?", "quintas?", "sextas?"].map((w, i) => maybe(w, DAYS[i]!)),
    ...each("janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro", MONTHS),
  ],
};

export function datesIn(text: string, lang: TalkLang): { must: Set<string>; may: Set<string> } {
  let left = text.normalize("NFC");
  const must = new Set<string>();
  const may = new Set<string>();
  for (const [re, id, how] of RULES[lang]) {
    re.lastIndex = 0;
    if (!re.test(left)) continue;
    re.lastIndex = 0;
    // «Anoche» puede ser hoy o ayer: no se borra con la primera regla que encaja.
    if (id === "" || how === "sure") left = left.replace(re, " · ");
    if (id === "") continue;
    may.add(id);
    if (how === "sure") must.add(id);
  }
  return { must, may };
}

/** ¿Nombra una un día o un mes que la otra no? */
export function datesDiffer(source: string, target: string, from: TalkLang, to: TalkLang): boolean {
  const a = datesIn(source, from);
  const b = datesIn(target, to);
  return [...a.must].some((d) => !b.may.has(d)) || [...b.must].some((d) => !a.may.has(d));
}
