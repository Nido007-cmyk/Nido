/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Margen lateral extra para centrar una pantalla completa en la columna
 * de lectura en tablets y plegables (theme/layout.ts). La raíz conserva
 * su fondo a todo el ancho y el contenido queda en READING_MAX_DP; en un
 * teléfono devuelve 0 y nada cambia. Se recalcula al girar.
 */
import { useWindowDimensions } from "react-native";
import { readingGutter } from "./ChatScreen.pure";

export function useReadingGutter(): number {
  const { width } = useWindowDimensions();
  return readingGutter(width, 0);
}
