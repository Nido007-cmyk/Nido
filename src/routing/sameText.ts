/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * IN-15 (auditoría 2026-12-23): las puertas del chat son funciones puras del
 * texto, y cada envío las pasaba varias veces sobre el mismo texto. Con 4.000
 * caracteres, la tabla de seguridad sola cuesta 40 a 57 ms en V8 (más en
 * Hermes), y se llamaba en el envío, otra vez en la puerta de Investigar y en
 * cada tecla mientras NIDO escribe. Esto recuerda las últimas respuestas: el
 * mismo texto en el mismo idioma se calcula una vez. Lo que detecta no cambia.
 */
export function sameTextOnce<L extends string, R>(fn: (text: string, lang: L) => R, size = 4): (text: string, lang: L) => R {
  const seen = new Map<string, R>();
  return (text: string, lang: L): R => {
    const key = `${lang}\u0000${text}`;
    if (seen.has(key)) {
      const known = seen.get(key) as R;
      // La más reciente queda al final: se olvida antes la más vieja.
      seen.delete(key);
      seen.set(key, known);
      return known;
    }
    const value = fn(text, lang);
    seen.set(key, value);
    if (seen.size > size) seen.delete(seen.keys().next().value as string);
    return value;
  };
}
