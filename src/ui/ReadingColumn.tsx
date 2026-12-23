/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Envoltorio de pantalla completa para tablets y plegables (revisión
 * senior, 2026-12-08). Con target 36, Android 16 ignora la orientación
 * vertical en pantallas de 600 dp o más y la app gira: este envoltorio
 * deja el fondo a todo el ancho y centra el contenido en la columna de
 * lectura (theme/layout.ts). En un teléfono el margen es 0 y la pantalla
 * queda exactamente igual.
 */
import React from "react";
import { View } from "react-native";
import { useTheme } from "./theme";
import { useReadingGutter } from "./useReadingGutter";

export function ReadingColumn({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const gutter = useReadingGutter();
  return <View style={{ flex: 1, backgroundColor: colors.bg.black, paddingHorizontal: gutter }}>{children}</View>;
}
