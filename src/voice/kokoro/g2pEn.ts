/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Pronunciación del inglés para la voz Kokoro.
 *
 * El inglés no se escribe como se pronuncia, así que aquí no bastan unas
 * reglas: se usa «phonemize» (MIT, JavaScript puro, con su diccionario
 * de pronunciaciones y reglas para las palabras que no están). Su salida
 * es AFI corriente y Kokoro aprendió el inglés con los símbolos de
 * misaki, que escribe los diptongos con una letra (eɪ → A, aɪ → I,
 * aʊ → W, ɔɪ → Y, oʊ → O), las africadas en un signo (tʃ → ʧ, dʒ → ʤ)
 * y la marca de acento delante de la vocal, no de la sílaba. Esta capa
 * hace esa conversión.
 *
 * El diccionario pesa cerca de 1,6 MB: se carga la primera vez que se
 * lee algo en inglés, no al abrir la app.
 */

const DIGRAPHS: Array<[RegExp, string]> = [
  [/eɪ/g, "A"],
  [/aɪ/g, "I"],
  [/aʊ/g, "W"],
  [/ɔɪ/g, "Y"],
  [/oʊ/g, "O"],
  [/tʃ/g, "ʧ"],
  [/dʒ/g, "ʤ"],
  [/ɝ/g, "ɜɹ"],
  [/ɚ/g, "əɹ"],
  [/ɫ/g, "l"],
  [/r/g, "ɹ"],
  [/g/g, "ɡ"],
  [/ʍ/g, "w"],
];

const VOWEL = "AIWYOaeiouæɑɐɒɔəɛɜɪʊʌᵻᵊ";
const STRESS_THEN_ONSET = new RegExp(`([ˈˌ])([^${VOWEL}ˈˌ\\s.,;:!?…"()]+)(?=[${VOWEL}])`, "g");

/** AFI de phonemize → símbolos de Kokoro (misaki). */
export function ipaToMisaki(ipa: string): string {
  let s = ipa;
  for (const [re, to] of DIGRAPHS) s = s.replace(re, to);
  // La marca de acento pasa de delante de la sílaba a delante de su vocal.
  s = s.replace(STRESS_THEN_ONSET, (_m, mark: string, onset: string) => `${onset}${mark}`);
  return s;
}

export type Phonemizer = (text: string) => string;

let cached: Phonemizer | null = null;

/** Carga el diccionario de inglés (la primera vez) y devuelve el pronunciador. */
export async function loadEnglishPhonemizer(): Promise<Phonemizer> {
  if (cached) return cached;
  const mod = (await import("phonemize")) as unknown as { phonemize: (t: string) => string };
  cached = (t: string) => mod.phonemize(t);
  return cached;
}

/** Un trozo de frase en inglés ya normalizado → fonemas de Kokoro, con el pronunciador ya cargado. */
export function englishToPhonemesWith(text: string, phonemizer: Phonemizer): string {
  // NIDO es una palabra, no una sigla.
  const prepared = text.replace(/\bNIDO\b/g, "Nido");
  return ipaToMisaki(phonemizer(prepared)).replace(/\s+/g, " ").trim();
}

/** Una frase en inglés ya normalizada → fonemas de Kokoro. */
export async function englishToPhonemes(text: string, phonemizer?: Phonemizer): Promise<string> {
  return englishToPhonemesWith(text, phonemizer ?? (await loadEnglishPhonemizer()));
}
