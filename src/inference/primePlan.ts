/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Leer por adelantado, en trozos.
 *
 * Casi toda la espera hasta la primera palabra es el modelo leyendo lo que va
 * delante de la pregunta (en la Tab A9+: 18,4 de 18,8 segundos). Ese texto no
 * depende de lo que se esté escribiendo, así que se puede leer mientras tanto
 * (LlamaEngine.primeTurn). El motor compara símbolo a símbolo lo que ya leyó
 * con lo que llega y sigue desde donde dejan de coincidir: el turno manda su
 * texto entero, igual que siempre, y solo se ahorra volver a leerlo. (Partir la
 * lectura cambia el redondeo, como ya pasa al seguir una conversación, y alguna
 * palabra puede salir distinta; los aciertos no bajan, está medido en
 * docs/perf/MIENTRAS_ESCRIBES_2026-12-29.md.)
 *
 * Se lee a trozos cortos porque quien envía no puede esperar: entre trozo y
 * trozo el motor queda libre. El tamaño se ajusta a lo que tarda cada aparato.
 *
 * Puro, sin motor.
 */

/** Lo que debe tardar un trozo: es lo más que puede esperar un envío que llegue a mitad. */
export const PRIME_SLICE_MS = 700;
export const PRIME_FIRST_CHARS = 160;
export const PRIME_MIN_CHARS = 60;
export const PRIME_MAX_CHARS = 2400;

/** Cuánto coinciden dos textos desde el principio. */
export function sharedChars(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  return i;
}

/**
 * Hasta dónde llega el próximo trozo: unos `size` caracteres después de `from`,
 * cortando antes de un espacio. Los modelos juntan el espacio con la palabra
 * que sigue, así que ahí el corte no parte ninguna.
 */
export function nextCut(text: string, from: number, size: number): number {
  const want = from + Math.max(1, size);
  if (want >= text.length) return text.length;
  for (let i = want; i > from + 1; i--) {
    if (text[i] === " " && /[\p{L}\p{N}]/u.test(text[i - 1]!)) return i;
  }
  for (let i = want + 1; i < text.length; i++) {
    if (text[i] === " " && /[\p{L}\p{N}]/u.test(text[i - 1]!)) return i;
  }
  return text.length;
}

/** El tamaño del siguiente trozo, según lo que tardó el último. */
export function nextSliceChars(chars: number, ms: number): number {
  if (!(ms > 0) || !(chars > 0)) return PRIME_FIRST_CHARS;
  const fit = Math.round((chars * PRIME_SLICE_MS) / ms);
  // Nunca más del doble de golpe: una lectura suelta muy rápida no dice cómo irá la siguiente.
  return Math.max(PRIME_MIN_CHARS, Math.min(PRIME_MAX_CHARS, chars * 2, fit));
}
