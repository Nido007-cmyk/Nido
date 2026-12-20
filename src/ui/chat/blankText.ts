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
const INVISIBLE_RE = /[\u00AD\u034F\u061C\u180E\u200B\u200C\u200D\u2060\u2800\u3164\u115F\u1160\uFEFF]/g;

export function isBlankMessageText(text: string): boolean {
  return !(text ?? "").replace(INVISIBLE_RE, "").trim();
}
