/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Limpieza de marcado a punto fijo para los scripts que
// convierten HTML de terceros en texto de paquete (partida
// BOAR-127 de la cola de adopciones: la forma de BOAR, PR
// #135, reescrita desde su especificación).
//
// Quitar una coincidencia puede ENSAMBLAR otra: «<!-<b>!-- x
// -->» no contiene ningún comentario hasta que el strip de
// tags retira «<b>» y el residuo se recompone. Una sola pasada
// por regex deja ese residuo vivo (la clase de la alerta
// CodeQL js/incomplete-multi-character-sanitization);
// repetir hasta que el texto deja de cambiar lo cierra.
//
// Tope: tras maxPasses pasadas que aún cambian el texto, una
// pasada más y se borra todo «<» restante: ningún tag ni
// comentario puede sobrevivir y el coste queda acotado ante
// entradas anidadas a propósito.

/**
 * Aplica `re` sobre `s` hasta el punto fijo (o el tope).
 * `by` es el reemplazo de cada coincidencia: un espacio por
 * defecto, el que usa htmlToText en esta casa.
 */
export function stripAll(s, re, by = " ", maxPasses = 100) {
  let out = String(s);
  let prev;
  for (let i = 0; i < maxPasses; i++) {
    prev = out;
    out = out.replace(re, by);
    if (out === prev) return out;
  }
  return out.replace(re, by).replace(/</g, "");
}
