/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Una expresión regular armada con `new RegExp`, compilada una sola vez.
 *
 * Hermes compila de antemano las que se escriben /así/, pero las que se arman
 * con texto las compila cada vez que se llega a esa línea, y las que llevan
 * \p{L} con la bandera «u» son caras. Dentro de funciones que corren en cada
 * mensaje eran unas 45, casi todo lo que tardaba en saberse si una frase era
 * una orden. (Node guarda las compiladas y no lo nota: medir en Hermes.)
 *
 * Solo para patrones fijos de la app: con texto de la persona dentro, la lista
 * crecería sin fin y guardaría lo que escribió.
 */
const compiled = new Map<string, RegExp>();

export function cachedRe(source: string, flags = ""): RegExp {
  const key = `${flags}/${source}`;
  let re = compiled.get(key);
  if (!re) {
    re = new RegExp(source, flags);
    compiled.set(key, re);
  }
  // Con «g» recuerda por dónde iba: quien la pide empieza de cero, como con una nueva.
  re.lastIndex = 0;
  return re;
}
