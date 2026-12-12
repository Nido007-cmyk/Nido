/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * UI común (2026-12-12, aprobada por Aldo el 2026-12-11): el puente entre
 * los tokens comunes (tokens.generated.ts, el mismo JSON que usa NIDO PC)
 * y los componentes del kit. Todo color, tamaño de letra, espacio, radio,
 * sombra y duración del kit sale de aquí; ningún componente escribe un hex.
 */
import { useMemo } from "react";
import { Platform, type TextStyle, type ViewStyle } from "react-native";
import type { FontScale, ThemeId } from "../../models/settings";
import { useTheme } from "../theme/ThemeContext";
import { nidoTokens } from "../theme/tokens.generated";

export type KitColors = Readonly<Record<keyof typeof nidoTokens.light, string>>;
export type TypeRole = "caption" | "label" | "body" | "bodyLg" | "title" | "titleLg" | "display" | "mono";

/** Los colores del tema que se pinta: Night Garden usa la capa oscura. */
export function kitColors(themeId: ThemeId): KitColors {
  return themeId === "nightgarden" ? nidoTokens.dark : nidoTokens.light;
}

/** El mismo salto que typography.ts aplica a la escala de letra de Ajustes. */
export const FONT_SCALE_DELTA: Record<FontScale, number> = { compact: -1.5, standard: 0, large: 3 };

/**
 * La cara de letra para un peso. En Android la familia es el nombre del
 * fichero (plugins/withNidoFonts.js): Atkinson normal y _bold forman una
 * familia y fontWeight elige; la seminegrita es su propio fichero, y
 * Source Serif 4 ya es seminegrita. Fuera de Android, la del sistema con
 * el peso numérico.
 */
export function fontFace(family: "sans" | "serif" | "mono", weight: number): Pick<TextStyle, "fontFamily" | "fontWeight"> {
  if (family === "mono") {
    return { fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }), fontWeight: weight >= 600 ? "600" : "400" };
  }
  if (Platform.OS !== "android") {
    return {
      fontFamily: family === "serif" ? Platform.select({ ios: "Georgia", default: "serif" }) : Platform.select({ ios: "System", default: "sans-serif" }),
      fontWeight: String(weight) as TextStyle["fontWeight"],
    };
  }
  if (family === "serif") return { fontFamily: "SourceSerif4", fontWeight: "normal" };
  if (weight >= 700) return { fontFamily: "AtkinsonHyperlegibleNext", fontWeight: "bold" };
  if (weight >= 600) return { fontFamily: "AtkinsonHyperlegibleNextSemiBold", fontWeight: "normal" };
  // 400 y 500 (caption): no hay fichero de 500, se pinta la normal.
  return { fontFamily: "AtkinsonHyperlegibleNext", fontWeight: "normal" };
}

/** Un papel de la escala de letra común, con la escala de Ajustes aplicada y nunca bajo 12. */
export function kitText(role: TypeRole, scale: FontScale = "standard"): TextStyle {
  const r = nidoTokens.type[role];
  const size = Math.max(nidoTokens.type.minSize, r.size + FONT_SCALE_DELTA[scale]);
  return {
    ...fontFace(r.family, r.weight),
    fontSize: size,
    lineHeight: Math.round((size * r.line) / r.size),
  };
}

export const space = nidoTokens.space;
export const radius = nidoTokens.radius;
/** Zona táctil mínima del móvil. */
export const TOUCH = nidoTokens.touch.mobile;
export const motion = nidoTokens.motion;

/** La sombra de una elevación; en oscuro no hay sombras (sube la superficie). */
export function kitShadow(level: "flat" | "raised" | "overlay", dark: boolean, ink: string): ViewStyle {
  const e = nidoTokens.elevation[level];
  if (dark || e.opacity === 0) return {};
  return {
    shadowColor: ink,
    shadowOffset: { width: 0, height: e.y },
    shadowOpacity: e.opacity,
    shadowRadius: e.blur / 2,
    elevation: level === "overlay" ? 8 : 2,
  };
}

/**
 * El velo detrás de un diálogo o una hoja: la tinta del tema claro al 45 %
 * (el bg.overlay de siempre) y negro al 62 % en oscuro.
 */
export function scrim(dark: boolean): string {
  if (dark) return "rgba(0, 0, 0, 0.62)";
  const ink = nidoTokens.light.textPrimary;
  const rgb = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16)).join(", ");
  return `rgba(${rgb}, 0.45)`;
}

export type Kit = {
  c: KitColors;
  dark: boolean;
  text: (role: TypeRole) => TextStyle;
  shadow: (level: "flat" | "raised" | "overlay") => ViewStyle;
};

/** Colores, letra y sombras del tema y la escala de letra en curso. */
export function useKit(): Kit {
  const { themeId, fontScale } = useTheme();
  return useMemo(() => {
    const c = kitColors(themeId);
    const dark = themeId === "nightgarden";
    return {
      c,
      dark,
      text: (role: TypeRole) => kitText(role, fontScale),
      shadow: (level: "flat" | "raised" | "overlay") => kitShadow(level, dark, c.textPrimary),
    };
  }, [themeId, fontScale]);
}
