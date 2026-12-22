/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { useRef } from "react";

/**
 * Una función que nunca cambia de identidad y siempre ejecuta la versión del
 * último pintado (2026-12-21). Para lo que se pasa a piezas memorizadas: un
 * callback que depende de los mensajes cambiaba con cada trozo de respuesta y
 * repintaba todas las burbujas, el menú y el campo de texto.
 *
 * Solo para manejadores (toques, envíos). No llamarla mientras se pinta.
 */
export function useStable<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const latest = useRef(fn);
  latest.current = fn;
  return useRef((...args: A) => latest.current(...args)).current;
}
