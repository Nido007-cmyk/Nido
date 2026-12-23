/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Revisión senior (2026-12-08) · pantallas grandes. Con target 36,
 * Android 16 ignora `orientation: portrait` en pantallas de 600 dp o
 * más (tablets, plegables abiertos): la app gira y el contenido se
 * estiraba a todo el ancho. Una sola medida para la columna de
 * lectura: la conversación (ChatScreen.pure.ts, readingGutter) y las
 * páginas de Ajustes, Copia, Licencias y Acerca de (surfaces.ts, page).
 * En un teléfono (menos de 760 dp de ancho) no cambia nada.
 */
export const READING_MAX_DP = 760;
