/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * surfaces.ts — piezas de estilo compartidas por las pantallas (rediseño
 * 2026-10-10). Una sola definición de página, barra superior, tarjeta,
 * etiqueta de sección, fila y botones, para que todas las pantallas se vean
 * igual que el chat: fondo de página cálido, tarjetas claras de esquinas
 * redondeadas, botones en píldora y un solo color de acento.
 *
 * Cada pantalla sigue teniendo su StyleSheet; aquí solo vive lo común.
 */
import type { TextStyle, ViewStyle } from "react-native";
import type { Colors } from "./colors";
import type { Typography } from "./typography";
import { READING_MAX_DP } from "./layout";
import { kitColors } from "../kit/colors";
import { SPARE } from "../kit/spare";

/** Alto mínimo de cualquier control táctil (guía de accesibilidad de Android). */
export const MIN_TOUCH = 48;

export interface Surfaces {
  page: ViewStyle;
  topBar: ViewStyle;
  topBarTitle: TextStyle;
  topBarAction: ViewStyle;
  topBarActionText: TextStyle;
  sectionLabel: TextStyle;
  card: ViewStyle;
  inset: ViewStyle;
  body: TextStyle;
  caption: TextStyle;
  primaryButton: ViewStyle;
  primaryButtonText: TextStyle;
  secondaryButton: ViewStyle;
  secondaryButtonText: TextStyle;
  dangerButton: ViewStyle;
  dangerButtonText: TextStyle;
  note: ViewStyle;
  noteText: TextStyle;
  warning: ViewStyle;
  warningText: TextStyle;
  input: ViewStyle & TextStyle;
}

export function makeSurfaces(colors: Colors, typography: Typography): Surfaces {
  // UI común (2026-12-12): botones, avisos y notas toman los tokens del kit.
  const k = kitColors(colors.id);
  const button: ViewStyle = {
    minHeight: MIN_TOUCH,
    borderRadius: 9999,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  };
  const buttonText: TextStyle = {
    ...typography.ui.body,
    fontWeight: "600",
    ...SPARE,
  };
  return {
    // Columna de lectura en pantallas grandes (theme/layout.ts): en un
    // teléfono width 100 % manda; en una tablet la página se centra.
    page: { flex: 1, backgroundColor: colors.bg.black, width: "100%", maxWidth: READING_MAX_DP, alignSelf: "center" },
    topBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 10,
      backgroundColor: colors.bg.black,
    },
    topBarTitle: {
      ...typography.ui.title,
      color: colors.text.heading,
      fontWeight: "700",
      flexShrink: 1,
    },
    topBarAction: {
      minHeight: MIN_TOUCH,
      paddingHorizontal: 16,
      borderRadius: 9999,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: k.accentSoft,
    },
    topBarActionText: {
      ...typography.ui.caption,
      color: k.accentText,
      fontWeight: "700",
    },
    // 0.1.117 (UI nueva): rótulos de sección en minúscula de frase, nada
    // en MAYÚSCULAS, a tamaño legible.
    sectionLabel: {
      ...typography.ui.caption,
      color: colors.text.secondary,
      fontWeight: "700",
      letterSpacing: 0.2,
    },
    card: {
      backgroundColor: colors.bg.card,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      padding: 16,
      gap: 8,
      shadowColor: "#15201A",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 3,
      elevation: 1,
    },
    inset: {
      backgroundColor: colors.bg.cardElevated,
      borderRadius: 12,
      padding: 12,
    },
    body: {
      ...typography.ui.body,
      color: colors.text.secondary,
    },
    caption: {
      ...typography.ui.caption,
      color: colors.text.secondary,
    },
    primaryButton: {
      ...button,
      backgroundColor: k.buttonPrimaryBg,
      borderColor: k.buttonPrimaryBg,
    },
    primaryButtonText: { ...buttonText, color: k.buttonPrimaryText },
    secondaryButton: {
      ...button,
      backgroundColor: colors.bg.card,
      borderColor: colors.border.elevated,
    },
    secondaryButtonText: { ...buttonText, color: colors.text.primary },
    dangerButton: {
      ...button,
      backgroundColor: "transparent",
      borderColor: k.danger,
    },
    dangerButtonText: { ...buttonText, color: k.dangerText },
    note: {
      backgroundColor: k.accentSoft,
      borderRadius: 16,
      padding: 12,
    },
    noteText: {
      ...typography.ui.caption,
      color: k.accentText,
    },
    warning: {
      backgroundColor: k.warningSoft,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: k.warningIcon,
      padding: 12,
    },
    warningText: {
      ...typography.ui.caption,
      color: k.warningText,
    },
    input: {
      ...typography.ui.body,
      minHeight: MIN_TOUCH,
      backgroundColor: k.fieldBg,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: k.fieldBorder,
      paddingHorizontal: 14,
      paddingVertical: 10,
      color: colors.text.primary,
    },
  };
}
