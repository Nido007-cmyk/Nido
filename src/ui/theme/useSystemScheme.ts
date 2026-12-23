/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El tema del teléfono, claro u oscuro, también al volver.
 *
 * React Native lo lee al arrancar y solo lo cambia si Android avisa a la pantalla
 * abierta. Al salir con «Atrás» ya no hay pantalla que reciba el aviso: si mientras
 * tanto anochecía, NIDO volvía con el tema de día (tablet emulada, 2026-12-23).
 * Por eso se vuelve a leer al ponerse delante y al recuperar el foco, que es lo que
 * pasa al cerrar los ajustes rápidos.
 */
import { useEffect, useReducer } from "react";
import { Appearance, AppState, useColorScheme, type ColorSchemeName } from "react-native";

export function useSystemScheme(): ColorSchemeName | null | undefined {
  const scheme = useColorScheme();
  const [, repaint] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const reread = () => {
      const before = Appearance.getColorScheme();
      // «unspecified» es seguir al teléfono, lo que NIDO hace siempre: aquí solo obliga a leerlo.
      Appearance.setColorScheme("unspecified");
      if (Appearance.getColorScheme() !== before) repaint();
    };
    const front = AppState.addEventListener("change", (state) => {
      if (state === "active") reread();
    });
    const focus = AppState.addEventListener("focus", reread);
    return () => {
      front.remove();
      focus.remove();
    };
  }, []);
  return scheme;
}
