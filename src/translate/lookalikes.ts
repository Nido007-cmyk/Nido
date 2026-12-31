/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * lookalikes.ts: las palabras que se cambian una por otra y cambian lo que se hace.
 *
 * Los números podían cuadrar y la frase estar mal: «una cucharadita» salía «one
 * tablespoon», «dentro de dos semanas», «in two months», y «antes de comer», «after
 * eating». Cada familia son palabras que no pueden cruzarse. Solo se duda cuando a
 * los dos lados se dice una sola de la familia y no es la misma: si una lengua no
 * la nombra o las nombra todas, no hay con qué comparar y no se dice nada.
 */
import type { TalkLang } from "./translate";

type Words = Record<TalkLang, string>;
const w = (es: string, en: string, pt: string): Words => ({ es, en, pt });

/** Sin acentos ni apóstrofos y en minúsculas: así llega el texto. */
const SPAN: Words = w("(?:minutos?|horas?|dias?|semanas?|mes|meses|anos?)", "(?:minutes?|hours?|days?|weeks?|months?|years?)", "(?:minutos?|horas?|dias?|semanas?|mes|meses|anos?)");
const SOME: Words = w("(?:\\d+|un|una|dos|tres|cuatro|cinco|seis)", "(?:\\d+|a|an|one|two|three|four|five|six|a few)", "(?:\\d+|um|uma|dois|duas|tres|quatro|cinco|seis)");

const FAMILIES: readonly (readonly Words[])[] = [
  // Lo que dura o lo que falta.
  [
    w("segundos", "seconds", "segundos"),
    w("minutos?", "minutes?", "minutos?"),
    w("horas?", "hours?", "horas?"),
    w("dias?(?! de la semana)", "days?", "dias?(?! da semana)"),
    w("semanas?", "weeks?", "semanas?"),
    w("mes|meses", "months?", "mes|meses"),
    w("anos?", "years?", "anos?"),
  ],
  // Lo que se toma.
  [
    w("cucharaditas?|cucharas? de te", "teaspoons?|teaspoonfuls?|tsp", "colher(?:es)? de cha|colherinhas?"),
    w("cucharadas?|cucharas? soperas?", "tablespoons?|tablespoonfuls?|tbsp", "colher(?:es)? de sopa"),
    w("tazas?", "cups?", "xicaras?"),
    w("gotas?", "drops?", "gotas?"),
  ],
  [
    w("mg|miligramos?", "mg|milligrams?", "mg|miligramas?"),
    w("mcg|microgramos?", "mcg|micrograms?", "mcg|microgramas?"),
    w("g|gramos?", "g|grams?", "g|gramas?"),
    w("kg|kilos?|kilogramos?", "kg|kilos?|kilograms?", "kg|quilos?|quilogramas?"),
    w("ml|mililitros?", "ml|milliliters?|millilitres?", "ml|mililitros?"),
    w("l|litros?", "l|liters?|litres?", "l|litros?"),
    w("libras?", "pounds?|lbs?", "libras?"),
    w("onzas?", "ounces?|oz", "oncas?"),
  ],
  // El momento del día, dicho sin hora.
  [
    w("(?:por|en|de|cada) la manana|todas las mananas|cada manana|esta manana", "in the morning|every morning|this morning|each morning", "(?:de|pela|da|na) manha|toda manha|todas as manhas|esta manha"),
    w("(?:por|en|de) la tarde|cada tarde|esta tarde", "in the afternoon|every afternoon|this afternoon", "(?:de|pela|da|a) tarde|esta tarde|toda tarde"),
    w("(?:por|en|de) la noche|cada noche|todas las noches|esta noche", "at night|every night|each night|tonight|in the evening|this evening|every evening", "(?:de|pela|da|a) noite|toda noite|todas as noites|esta noite|hoje a noite"),
  ],
  [w("antes", "before", "antes"), w("despues", "after|afterwards", "depois|apos")],
  [w("hoy", "today|tonight", "hoje"), w("ayer", "yesterday", "ontem")],
  // Lo que da alergia.
  [
    w("cacahuates?|cacahuetes?|mani|manies", "peanuts?", "amendoim|amendoins"),
    w("almendras?", "almonds?", "amendoas?"),
    w("nuez|nueces", "nuts?|walnuts?|tree nuts?", "noz|nozes|castanhas?"),
  ],
  [w("leche", "milk", "leite"), w("huevos?", "eggs?", "ovos?"), w("mariscos?|camaron(?:es)?", "shellfish|seafood|shrimps?|prawns?", "mariscos?|frutos do mar|camarao|camaroes"), w("trigo", "wheat", "trigo"), w("soja|soya", "soy|soya|soybeans?", "soja")],
  // Quién lo toma o a quién le pasa.
  [w("caliente", "hot", "quente"), w("fri[oa]", "cold", "fri[oa]")],
  [w("arriba", "up|upstairs|above", "em cima|acima|para cima"), w("abajo", "down|downstairs|below", "embaixo|abaixo|para baixo")],
  [w("abiert[oa]s?|abre", "open|opens", "abert[oa]s?|abre"), w("cerrad[oa]s?|cierra", "closed|closes|shut", "fechad[oa]s?|fecha")],
  // Lo contrario de lo que se mandó: con una medicina, es la diferencia.
  [
    w("dej(?:e|a|ar|en) de|suspend\\w+", "stop(?:ped)? (?:\\w+ing|it)|quit \\w+ing|discontinue", "(?:pare|parar|deixe|deixar) de|suspend\\w+"),
    w("sig(?:a|ue|an) \\w+ndo\\w*|continu\\w+", "keep \\w+ing|continu\\w+", "continu\\w+"),
  ],
  [
    w("aument\\w+|sub(?:a|ir) (?:la|el) (?:dosis|temperatura|volumen)", "increas\\w+|rais(?:e|ed|ing)", "aument\\w+"),
    w("baj(?:e|ar) (?:la|el) (?:dosis|temperatura|volumen)|redu(?:zca|cir|jo|ce)|disminu\\w+", "lower(?:s|ed|ing)? (?:the|your|his|her)|reduc\\w+|decreas\\w+", "baix(?:e|ar) a|redu(?:za|zir|ziu)|diminu\\w+"),
  ],
  [w("positiv[oa]s?", "positive", "positiv[oa]s?"), w("negativ[oa]s?", "negative", "negativ[oa]s?")],
  [w("mas de(?= (?:\\d|un|una|dos|tres))", "more than|older than", "mais de(?= (?:\\d|um|uma|dois|duas|tres))"), w("menos de(?= (?:\\d|un|una|dos|tres))", "less than|fewer than|younger than", "menos de(?= (?:\\d|um|uma|dois|duas|tres))")],
  // «Hace dos años» no es «dentro de dos años». «Hace dos días que no come» sí puede ser «in two days».
  [
    w(`(?<!desde )hace (?:unos |unas )?${SOME.es} ${SPAN.es}(?! que)`, "ago", `(?:ha|faz) (?:uns |umas )?${SOME.pt} ${SPAN.pt}(?! que)|atras`),
    w(`(?:en|dentro de) ${SOME.es} ${SPAN.es}`, `in ${SOME.en} ${SPAN.en}`, `(?:em|dentro de|daqui a) ${SOME.pt} ${SPAN.pt}`),
  ],
  [w("(?<!mil |\\d000 )millon(?:es)?", "millions?", "milh(?:ao|oes)"), w("(?:mil|\\d+000) millones", "billions?", "bilh(?:ao|oes)")],
  [w("encendid[oa]s?|prendid[oa]s?", "(?:is|are|left|turned) on(?! \\w)", "aces[oa]s?|ligad[oa]s?"), w("apagad[oa]s?", "(?:is|are|turned) off", "apagad[oa]s?|desligad[oa]s?")],
  [w("estan? viv[oa]s?|con vida", "alive", "(?:esta|estao) viv[oa]s?|com vida"), w("muert[oa]s?|murio|fallec\\w+", "dead|died|deceased|passed away", "mort[oa]s?|morreu|falec\\w+")],
  // De quién se habla.
  [w("hermano", "brother", "irmao"), w("hermana", "sister", "irma")],
  [w("hijo", "son", "filho"), w("hija", "daughter", "filha")],
  [w("padre|papa", "father|dad", "pai"), w("madre|mama", "mother|mom|mum", "mae")],
  [w("esposo|marido", "husband", "esposo|marido"), w("esposa", "wife", "esposa")],
  // Quién debe a quién.
  [w("(?:le|te|les) deb(?:o|emos)", "(?:i|we) owe (?:you|him|her|them)", "(?:lhe|te) dev(?:o|emos)|dev(?:o|emos) (?:a |para )?voces?"), w("(?:me|nos) deben?", "owes? (?:me|us)", "(?:me|nos) deve[m]?")],
  [w("empuj(?:e|a|en|ar)", "push", "empurr(?:e|a|ar)"), w("jal(?:e|a|ar)|tir(?:e|a) de", "pull", "pux(?:e|a|ar)")],
];

const plain = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "");
const rule = (words: string): RegExp => new RegExp(`(?<![\\p{L}])(?:${words})(?![\\p{L}\\p{N}])`, "gu");
const RULES = FAMILIES.map((family) => family.map((x) => ({ es: rule(x.es), en: rule(x.en), pt: rule(x.pt) })));

/** Horas y edades llevan esas palabras sin ser una duración: «3 horas da tarde», «24 horas», «años de edad». */
const NOT_A_SPAN = /(?<![\p{L}])\d{1,2}(?:[:h]\d{2})?\s+horas\s+(?:da|de la|del|de)(?![\p{L}])/gu;

/** Cuál de la familia se dice, si es una sola. */
function only(text: string, family: (typeof RULES)[number], lang: TalkLang): number | null {
  let found: number | null = null;
  for (const [i, words] of family.entries()) {
    words[lang].lastIndex = 0;
    if (!words[lang].test(text)) continue;
    if (found !== null) return null;
    found = i;
  }
  return found;
}

/** ¿Se cambió una palabra por la de al lado? */
export function lookalikeChanged(source: string, target: string, from: TalkLang, to: TalkLang): boolean {
  const [a, b] = [plain(source).replace(NOT_A_SPAN, " "), plain(target).replace(NOT_A_SPAN, " ")];
  return RULES.some((family) => {
    const x = only(a, family, from);
    const y = x === null ? null : only(b, family, to);
    return y !== null && x !== y;
  });
}
