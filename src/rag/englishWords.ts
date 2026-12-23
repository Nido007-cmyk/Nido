/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Pistas del español y del portugués que también son palabras inglesas.
 *
 * El idioma de un texto se decide contando palabras pista, y «do» lo es del
 * portugués y «son» del español. Así, «how do I cook rice» se leía como
 * portuguesa y «my son ate a battery» como española: la búsqueda prefería
 * textos en ese idioma, la voz los leía con su acento y la enciclopedia
 * portuguesa entera entraba en un teléfono en inglés, que tardaba en
 * prepararla para nada. De 343 preguntas de primeros auxilios en inglés, 95 se
 * leían como portuguesas («what do I do if…»). Si el texto trae alguna palabra
 * que solo existe en inglés, esas no cuentan. «He» y «has» se quedan fuera:
 * también son español.
 */
const ONLY_ENGLISH = new Set(
  ("i you she we they my your his her our their what how who when where why which does did can could should would will " +
    "there the and are was were this that with from have been an at on if not " +
    "get got put make made take need want know tell give after before about into over under them him than then too very just because while during until between").split(" "),
);
const ALSO_ENGLISH = new Set("do as os son con al un um e dos".split(" "));

/** Las palabras que cuentan como pista del español o del portugués. */
export function foreignHintWords(words: readonly string[]): readonly string[] {
  return words.some((w) => ONLY_ENGLISH.has(w)) ? words.filter((w) => !ALSO_ENGLISH.has(w)) : words;
}
