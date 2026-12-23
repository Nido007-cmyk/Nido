/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Fondo de la ventana de Android detrás de la app.
 *
 * Con «Como el sistema», la app pinta claro u oscuro según el teléfono,
 * pero la ventana nativa que hay debajo (la que se ve un instante al
 * abrir, al girar la pantalla o al cambiar de app) tiene su propio color.
 * Expo pide expo-system-ui para que esa ventana siga el tema: sin ella se
 * puede ver un destello del color equivocado. Aquí se le da el fondo de
 * página del tema que se está pintando, y solo cuando cambia.
 *
 * Si la llamada nativa falla, la app sigue igual: es un detalle visual,
 * nunca bloquea nada, y el siguiente cambio de tema lo vuelve a intentar.
 */
import * as SystemUI from "expo-system-ui";

let last: string | null = null;

export function syncWindowBackground(color: string): void {
  if (color === last) return;
  last = color;
  SystemUI.setBackgroundColorAsync(color).catch(() => {
    last = null;
  });
}

/** Solo para pruebas: olvida el último color enviado. */
export function resetWindowBackgroundForTests(): void {
  last = null;
}
