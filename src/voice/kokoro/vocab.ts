/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La tabla de símbolos de Kokoro-82M v1.0: cada fonema que el modelo
 * conoce y su número de entrada. Copiada del config.json del modelo
 * (hexgrad/Kokoro-82M, Apache-2.0, el mismo vocabulario que lleva el
 * tokenizer.json de onnx-community/Kokoro-82M-v1.0-ONNX). El 0 es el
 * relleno «$» que va al principio y al final de cada frase.
 *
 * Un símbolo que no está aquí no existe para el modelo: el tokenizador
 * lo descarta, igual que hace el tokenizador de referencia.
 */
export const KOKORO_VOCAB: Readonly<Record<string, number>> = {
  ";": 1, ":": 2, ",": 3, ".": 4, "!": 5, "?": 6, "—": 9, "…": 10, '"': 11, "(": 12, ")": 13,
  "“": 14, "”": 15, " ": 16, "̃": 17,
  "ʣ": 18, "ʥ": 19, "ʦ": 20, "ʨ": 21, "ᵝ": 22, "ꭧ": 23,
  A: 24, I: 25, O: 31, Q: 33, S: 35, T: 36, W: 39, Y: 41, "ᵊ": 42,
  a: 43, b: 44, c: 45, d: 46, e: 47, f: 48, h: 50, i: 51, j: 52, k: 53, l: 54, m: 55, n: 56,
  o: 57, p: 58, q: 59, r: 60, s: 61, t: 62, u: 63, v: 64, w: 65, x: 66, y: 67, z: 68,
  "ɑ": 69, "ɐ": 70, "ɒ": 71, "æ": 72, "β": 75, "ɔ": 76, "ɕ": 77, "ç": 78, "ɖ": 80, "ð": 81,
  "ʤ": 82, "ə": 83, "ɚ": 85, "ɛ": 86, "ɜ": 87, "ɟ": 90, "ɡ": 92, "ɥ": 99, "ɨ": 101, "ɪ": 102,
  "ʝ": 103, "ɯ": 110, "ɰ": 111, "ŋ": 112, "ɳ": 113, "ɲ": 114, "ɴ": 115, "ø": 116, "ɸ": 118,
  "θ": 119, "œ": 120, "ɹ": 123, "ɾ": 125, "ɻ": 126, "ʁ": 128, "ɽ": 129, "ʂ": 130, "ʃ": 131,
  "ʈ": 132, "ʧ": 133, "ʊ": 135, "ʋ": 136, "ʌ": 138, "ɣ": 139, "ɤ": 140, "χ": 142, "ʎ": 143,
  "ʒ": 147, "ʔ": 148, "ˈ": 156, "ˌ": 157, "ː": 158, "ʰ": 162, "ʲ": 164, "↓": 169, "→": 171,
  "↗": 172, "↘": 173, "ᵻ": 177,
};

/** El relleno que abre y cierra cada frase. */
export const KOKORO_PAD = 0;

/**
 * Las voces de Kokoro traen un estilo por cada longitud de 0 a 509
 * fonemas: una frase no puede pasar de ahí (el modelo admite 512
 * entradas contando los dos rellenos).
 */
export const KOKORO_MAX_PHONEMES = 509;

/** Fonemas → números del modelo, sin rellenos. Lo desconocido se descarta. */
export function phonemesToIds(phonemes: string): number[] {
  const out: number[] = [];
  for (const ch of phonemes) {
    const id = KOKORO_VOCAB[ch];
    if (id !== undefined) out.push(id);
  }
  return out;
}
