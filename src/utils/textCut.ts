/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría IN-10 (2026-12-23): cortar un texto largo sin partir una letra.
 *
 * `text.slice(0, n)` corta por unidades UTF-16: si el corte cae dentro de un
 * emoji, queda un sustituto suelto que SQLite guarda como «�»; si cae entre una
 * letra y su tilde combinada, entre las dos mitades de una bandera o dentro de
 * una familia unida con ZWJ, lo que se ve ya no es lo que se escribió. Hermes no
 * trae Intl.Segmenter, así que aquí se retrocede con las reglas de UAX #29 que
 * importan para el corte: pares sustitutos, marcas que se apoyan en la letra
 * anterior (combinantes, selectores de variante, tonos de piel, etiquetas,
 * vocales y finales del hangul), ZWJ, CR LF y banderas (indicadores regionales
 * de dos en dos). Cada paso es O(1): el retroceso es lineal en lo que retrocede.
 */

const MARK_RE = /\p{M}/u;

const isHigh = (u: number) => u >= 0xd800 && u <= 0xdbff;
const isLow = (u: number) => u >= 0xdc00 && u <= 0xdfff;
const isRegional = (cp: number) => cp >= 0x1f1e6 && cp <= 0x1f1ff;

/** Lo que se pega a lo anterior: nunca va al principio de una letra. */
function isExtend(cp: number): boolean {
  if (cp === 0x200c || cp === 0x200d) return true; // ZWNJ, ZWJ
  if (cp >= 0xfe00 && cp <= 0xfe0f) return true; // selectores de variante
  if (cp >= 0xe0100 && cp <= 0xe01ef) return true;
  if (cp >= 0x1f3fb && cp <= 0x1f3ff) return true; // tonos de piel
  if (cp >= 0xe0020 && cp <= 0xe007f) return true; // etiquetas (banderas de región)
  if ((cp >= 0x1160 && cp <= 0x11ff) || (cp >= 0xd7b0 && cp <= 0xd7ff)) return true; // hangul V y T
  if (cp < 0x300) return false;
  return MARK_RE.test(String.fromCodePoint(cp));
}

/** El punto de código que acaba justo antes de `i`, y cuántas unidades ocupa. */
function before(text: string, i: number): { cp: number; size: number } {
  const u = text.charCodeAt(i - 1);
  if (isLow(u) && i >= 2 && isHigh(text.charCodeAt(i - 2))) return { cp: text.codePointAt(i - 2)!, size: 2 };
  return { cp: u, size: 1 };
}

/**
 * El mayor índice ≤ `max` en el que se puede cortar `text` sin partir un par
 * sustituto ni una letra con lo que se le pega. Si todo el tramo es una sola
 * «letra» gigante (miles de marcas seguidas), corta al menos entre puntos de
 * código, nunca deja un sustituto suelto.
 */
export function safeCutIndex(text: string, max: number): number {
  if (max >= text.length) return text.length;
  if (max <= 0) return 0;
  let i = max;
  if (isLow(text.charCodeAt(i)) && isHigh(text.charCodeAt(i - 1))) i -= 1;
  const codePointSafe = i;
  while (i > 0) {
    const cp = text.codePointAt(i)!;
    const prev = before(text, i);
    if (isExtend(cp) || prev.cp === 0x200d || (cp === 0x0a && prev.cp === 0x0d)) {
      i -= prev.size;
      continue;
    }
    if (isRegional(cp) && isRegional(prev.cp)) {
      // Cuántos indicadores seguidos hay antes del corte: impar = media bandera.
      let k = 0;
      for (let j = i; j >= 2 && isRegional(before(text, j).cp); j -= 2) k++;
      if (k % 2 === 1) {
        i -= prev.size;
        continue;
      }
    }
    break;
  }
  return i > 0 ? i : codePointSafe;
}

/** `text` cortado a como mucho `max` unidades UTF-16 sin partir ninguna letra. */
export function cutText(text: string, max: number): string {
  return text.slice(0, safeCutIndex(text, max));
}
