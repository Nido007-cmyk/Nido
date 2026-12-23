/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Un punto de sobra, para el texto que mide lo que miden sus letras: el de un
 * botón, el que va en una fila o centrado. En pantallas de 1,75 o 2,6 píxeles
 * por punto ese ancho se redondea y a veces queda un píxel corto: la última
 * letra, o la última palabra, pasa a una línea que no se ve. «SOS» se leía «SO»
 * (Android emulado a tamaño de teléfono, 2026-12-23). Lo vigila
 * `textSpare.guard.test.ts`.
 */
export const SPARE = { paddingRight: 1 } as const;
