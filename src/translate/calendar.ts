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
    sure("(?:the )?day after tomorrow", "day+2"),
    // «Come back in two days» y «he hasn't eaten in two days»: puede ser pasado mañana, o un plazo.
    maybe("in (?:two|2) days", "day+2"),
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

// ------------------------------------------------------------ arreglar el día

/** Cómo se escribe cada día y cada mes, en el orden de DAYS y MONTHS. */
const WRITE: Record<TalkLang, { days: readonly string[]; months: readonly string[] }> = {
  es: { days: "lunes martes miércoles jueves viernes sábado domingo".split(" "), months: "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ") },
  en: { days: "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(" "), months: "January February March April May June July August September October November December".split(" ") },
  pt: { days: "segunda-feira terça-feira quarta-feira quinta-feira sexta-feira sábado domingo".split(" "), months: "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split(" ") },
};

type Named = { id: string; at: number; word: string };

/** Los días (o los meses) que se nombran, en su sitio y en orden. «Segunda» a secas solo cuenta con otro día al lado. */
function named(text: string, lang: TalkLang, ids: readonly string[]): Named[] {
  const out: Named[] = [];
  let left = text;
  for (const [re, id] of RULES[lang].filter((r) => ids.includes(r[1]) && r[2] === "sure")) {
    re.lastIndex = 0;
    left = left.replace(re, (word: string, ...rest: unknown[]) => {
      out.push({ id, at: rest.find((x): x is number => typeof x === "number")!, word });
      return "·".repeat(word.length);
    });
  }
  if (lang === "pt" && ids === DAYS && out.length > 0) {
    // «Às segundas, quartas e sextas-feiras»: los de una lista van sin «-feira» menos el último.
    for (const [re, id] of RULES.pt.filter((r) => ids.includes(r[1]) && r[2] === "maybe")) {
      re.lastIndex = 0;
      for (const m of left.matchAll(re)) if (/^\s*(?:,|e\s|ou\s|a\s|à\s)/iu.test(left.slice(m.index + m[0].length))) out.push({ id, at: m.index, word: m[0] });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * Un día de la semana y un mes tienen una sola traducción: no hay nada que
 * elegir. Si el modelo escribe otro («segunda-feira», «martes»), se pone el que
 * es. Solo si se ve cuál va con cuál: los mismos nombrados, y ninguno cambiado
 * de sitio. Si no, se queda como está y sale la duda.
 */
export function repairDates(source: string, target: string, from: TalkLang, to: TalkLang): string {
  let out = target.normalize("NFC");
  for (const [ids, key] of [[DAYS, "days"], [MONTHS, "months"]] as const) {
    let said = named(source.normalize("NFC"), from, ids);
    const wrote = named(out, to, ids);
    // «Às segundas, quartas e sextas», sin ningún «-feira»: si al otro lado hay tantos días, son días.
    if (from === "pt" && ids === DAYS && said.length === 0 && wrote.length > 1) said = looseDays(source);
    if (said.length === 0 || said.length !== wrote.length) continue;
    const wanted = new Set(said.map((x) => x.id));
    if (!wrote.every((x, i) => x.id === said[i]!.id || !wanted.has(x.id))) continue;
    for (let i = wrote.length - 1; i >= 0; i--) {
      const w = wrote[i]!;
      const k = ids.indexOf(said[i]!.id);
      if (w.id === said[i]!.id) continue;
      // En portugués «a segunda-feira» y «o sábado» llevan otro artículo: no se cambia uno por otro.
      if (to === "pt" && ids === DAYS && k >= 5 !== DAYS.indexOf(w.id) >= 5) continue;
      out = out.slice(0, w.at) + like(w.word, WRITE[to][key][k]!, to, ids === DAYS) + out.slice(w.at + w.word.length);
    }
  }
  return out;
}

function looseDays(source: string): Named[] {
  const out: Named[] = [];
  for (const [re, id] of RULES.pt.filter((r) => DAYS.includes(r[1]))) {
    re.lastIndex = 0;
    for (const m of source.normalize("NFC").matchAll(re)) if (!out.some((x) => x.at === m.index)) out.push({ id, at: m.index, word: m[0] });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** El plural, la mayúscula y el «-feira» de la palabra que se quita. */
function like(old: string, word: string, lang: TalkLang, day: boolean): string {
  let w = word;
  if (lang === "pt" && day && /-/.test(w) && !/feira/i.test(old)) w = w.split("-")[0]!;
  if (day && /s$/i.test(old) && lang !== "es") w = w.split("-").map((x) => `${x}s`).join("-");
  if (day && lang === "es" && /(?:sábado|domingo)$/i.test(w) && /(?:sábado|domingo)s$/i.test(old)) w += "s";
  return old[0] === old[0]!.toUpperCase() && old[0] !== old[0]!.toLowerCase() ? w[0]!.toUpperCase() + w.slice(1) : w;
}
