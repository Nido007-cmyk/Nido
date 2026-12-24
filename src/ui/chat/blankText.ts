/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * I-14: ¿el texto es solo espacios e invisibles? El `trim()` de
 * JS no quita U+200B, U+2060, U+3164 ni U+2800 (entre otros), así
 * que un mensaje de solo invisibles pasaba como texto: se enviaba
 * y llegaba al modelo con la burbuja vacía. Esta es LA decisión
 * de vacío del chat: la usan el botón de enviar y el envío, para
 * que nunca discrepen. La familia de invisibles es la misma que
 * la de los nombres de contacto (S12).
 */
// Resto de I-14 (auditoría 2026-12-23): también las marcas y controles de
// dirección (U+200E/F, U+202A-E, U+2066-9), los operadores invisibles
// (U+2061-4), el relleno hangul de media anchura (U+FFA0), los selectores
// de variante (U+FE00-F, U+E0100-EF), el carácter de objeto (U+FFFC), las
// anotaciones (U+FFF9-B), las etiquetas (U+E0000-7F), los selectores
// mongoles (U+180B-D, U+180F) y las vocales invisibles jemer (U+17B4-5).
// Solos no son texto; junto a un emoji o una letra, lo que queda cuenta.
const INVISIBLE_RE =
  /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\u2800\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9-\uFFFC\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;

export function isBlankMessageText(text: string): boolean {
  return !(text ?? "").replace(INVISIBLE_RE, "").trim();
}
