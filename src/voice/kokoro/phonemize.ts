/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Del texto de una respuesta a las frases de números que recibe Kokoro.
 *
 * 1. El texto se normaliza (cifras, siglas, símbolos → palabras).
 * 2. Se parte en frases por la puntuación fuerte.
 * 3. Cada frase pasa a fonemas con las reglas de su idioma.
 * 4. Una frase que no cabe en lo que el modelo admite se parte por las
 *    comas o, si no hay, entre palabras; la primera se corta antes, para
 *    que la voz empiece pronto.
 * 5. Cada trozo pasa a números con la tabla del modelo.
 *
 * Todo esto corre en el hilo de JavaScript, el mismo que pinta la
 * pantalla. Por eso el trabajo va por tramos cortos (una frase o, si es
 * larga, un grupo de palabras) y entre tramo y tramo se cede el turno a
 * la interfaz: una respuesta larga no congela la app mientras se prepara.
 */

import { englishToPhonemesWith, loadEnglishPhonemizer, type Phonemizer } from "./g2pEn";
import { spanishWordToPhonemes } from "./g2pEs";
import { portugueseWordToPhonemes } from "./g2pPt";
import { normalizeForKokoro } from "./normalize";
import type { KokoroLang } from "./numbers";
import { KOKORO_MAX_PHONEMES, phonemesToIds } from "./vocab";

/** Largo de trozo al que se apunta (en fonemas): por debajo del tope del modelo. */
export const TARGET_PHONEMES = 400;
/** La primera frase se corta en la primera coma pasado este largo, para empezar a hablar antes. */
export const FIRST_CHUNK_SOFT_LIMIT = 120;

const PUNCT = /^[.,;:!?…"()]+$/;

/**
 * Palabras por tramo. Medido con el Hermes de línea de órdenes
 * (scripts/hermes-router-cost.mjs): un tramo en inglés cuesta pocos
 * milisegundos si sus palabras están en el diccionario y menos de 30 ms
 * si ninguna lo está (se deducen por reglas). Así no se nota en la
 * pantalla.
 */
export const WORDS_PER_PIECE = 30;
/** Tiempo de trabajo seguido tras el que se cede el turno a la interfaz. */
export const YIELD_AFTER_MS = 8;

/** Fonemas de una frase en español o portugués, palabra a palabra. */
function wordsToPhonemes(sentence: string, lang: "es" | "pt"): string {
  const toPh = lang === "es" ? spanishWordToPhonemes : portugueseWordToPhonemes;
  const tokens = sentence.replace(/[¿¡]/g, "").match(/[\p{L}\p{M}'’-]+|[.,;:!?…"()]/gu) ?? [];
  let out = "";
  for (const tok of tokens) {
    if (PUNCT.test(tok)) {
      out = out.trimEnd() + tok + " ";
      continue;
    }
    const parts = tok.split("-").filter(Boolean).map(toPh).filter(Boolean);
    if (parts.length) out += parts.join(" ") + " ";
  }
  return out.trim();
}

/** Parte el texto normalizado en frases, guardando su puntuación final. */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  const re = /[^.!?;:…\n]+[.!?;:…]*/g;
  for (const m of text.matchAll(re)) {
    const s = m[0].trim();
    if (/[\p{L}]/u.test(s)) out.push(s);
  }
  return out;
}

/**
 * Parte los fonemas de una frase en trozos que caben. Corta después de
 * una coma (o de otra pausa) si puede, si no entre palabras, y en último
 * caso dentro de una palabra larguísima.
 */
export function chunkPhonemes(phonemes: string, opts: { first?: boolean } = {}): string[] {
  const words = phonemes.split(" ").filter(Boolean);
  const chunks: string[] = [];
  let cur: string[] = [];
  let len = 0;
  let first = opts.first ?? false;
  const push = () => {
    if (cur.length) chunks.push(cur.join(" "));
    cur = [];
    len = 0;
    first = false;
  };
  for (let w of words) {
    while ([...w].length > KOKORO_MAX_PHONEMES) {
      push();
      const cps = [...w];
      chunks.push(cps.slice(0, TARGET_PHONEMES).join(""));
      w = cps.slice(TARGET_PHONEMES).join("");
    }
    const wl = [...w].length + (cur.length ? 1 : 0);
    if (len + wl > TARGET_PHONEMES) push();
    cur.push(w);
    len += wl;
    const pause = /[,;:]$/.test(w);
    if (pause && first && len >= FIRST_CHUNK_SOFT_LIMIT) push();
    else if (pause && len >= TARGET_PHONEMES * 0.75) push();
  }
  push();
  return chunks;
}

export interface KokoroUtterance {
  /** Los fonemas, para pruebas y diagnóstico. */
  phonemes: string;
  /** Los números del modelo, sin los rellenos. */
  ids: number[];
  /**
   * El trozo de texto (ya normalizado) del que salen estos fonemas. Si
   * la voz Kokoro falla a media lectura, la voz del sistema sigue desde
   * el primer trozo que no sonó, en vez de cortar la respuesta.
   */
  text: string;
}

/**
 * Parte una frase larga en grupos de como mucho `WORDS_PER_PIECE`
 * palabras. Corta tras una coma si la hay en la segunda mitad del grupo,
 * para que el corte caiga en una pausa natural.
 */
export function splitLongSentence(sentence: string, max: number = WORDS_PER_PIECE): string[] {
  const words = sentence.split(/\s+/).filter(Boolean);
  if (words.length <= max) return words.length ? [words.join(" ")] : [];
  const out: string[] = [];
  let i = 0;
  while (i < words.length) {
    let end = Math.min(i + max, words.length);
    if (end < words.length) {
      for (let j = end - 1; j >= i + Math.floor(max / 2); j--) {
        if (/[,;:]$/.test(words[j])) {
          end = j + 1;
          break;
        }
      }
    }
    out.push(words.slice(i, end).join(" "));
    i = end;
  }
  return out;
}

/**
 * Los tramos de la preparación, uno por cada `next()`: el primero
 * normaliza el texto y cada uno de los siguientes pasa a fonemas un
 * grupo de palabras. El inglés necesita el pronunciador ya cargado.
 */
export function* utteranceSteps(
  text: string,
  lang: KokoroLang,
  phonemizer?: Phonemizer,
): Generator<KokoroUtterance[], void, void> {
  if (lang === "en" && !phonemizer) throw new Error("englishPhonemizerMissing");
  const normalized = normalizeForKokoro(text, lang);
  yield [];
  let first = true;
  for (const sentence of splitSentences(normalized)) {
    for (const piece of splitLongSentence(sentence)) {
      const phonemes = lang === "en" ? englishToPhonemesWith(piece, phonemizer!) : wordsToPhonemes(piece, lang);
      const out: KokoroUtterance[] = [];
      for (const chunk of chunkPhonemes(phonemes, { first })) {
        const ids = phonemesToIds(chunk);
        // Solo pausas y espacios (números del 1 al 16) no se mandan a leer.
        if (ids.some((id) => id > 16)) out.push({ phonemes: chunk, ids, text: piece });
      }
      if (out.length) first = false;
      yield out;
    }
  }
}

const yieldToUi = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * K-11: trozos con los que la lectura ya puede empezar. Con dos, el
 * nativo prepara el segundo mientras suena el primero y el resto se
 * prepara aquí mientras tanto (onFirst de textToUtterances).
 */
export const FIRST_BATCH_UTTERANCES = 2;

/** Texto limpio de una respuesta → trozos listos para el modelo. */
export async function textToUtterances(
  text: string,
  lang: KokoroLang,
  opts: {
    phonemizer?: Phonemizer;
    yieldToUi?: () => Promise<void>;
    now?: () => number;
    /**
     * K-11: se llama una vez, en cuanto están los primeros
     * FIRST_BATCH_UTTERANCES trozos (o todos, si hay menos), para que la
     * lectura empiece sin esperar a preparar una respuesta larga entera.
     * Lo que recibe es el principio exacto de lo que se devuelve al final.
     */
    onFirst?: (first: KokoroUtterance[]) => void;
  } = {},
): Promise<KokoroUtterance[]> {
  const phonemizer = lang === "en" ? (opts.phonemizer ?? (await loadEnglishPhonemizer())) : undefined;
  const pause = opts.yieldToUi ?? yieldToUi;
  const now = opts.now ?? Date.now;
  const out: KokoroUtterance[] = [];
  let firstSent = !opts.onFirst;
  let since = now();
  for (const step of utteranceSteps(text, lang, phonemizer)) {
    out.push(...step);
    if (!firstSent && out.length >= FIRST_BATCH_UTTERANCES) {
      firstSent = true;
      opts.onFirst!(out.slice());
    }
    if (now() - since >= YIELD_AFTER_MS) {
      await pause();
      since = now();
    }
  }
  if (!firstSent) opts.onFirst!(out.slice());
  return out;
}
