/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { ThemeId } from "../../models/settings";
import { nidoTokens } from "./tokens.generated";
import type { IconName } from "../components/icons/iconRegistry";

/**
 * UI común (tokens/nido.tokens.json): los huecos que tienen token con
 * significado salen del fichero generado, el mismo que usa NIDO PC. Los
 * demás (rgba de fondos suaves, tonos intermedios) siguen aquí hasta que
 * las pantallas pasen a los componentes comunes.
 */
type ThemeTokens = Readonly<Record<keyof typeof nidoTokens.light, string>>;
const L: ThemeTokens = nidoTokens.light;
const D: ThemeTokens = nidoTokens.dark;

/**
 * NIDO Design System — Tier 2 visual direction (frozen 2026-09-27),
 * re-tinted in 0.1.117 («UI nueva»): pine #1E5B45 on warm paper #F6F4EF,
 * crimson only for emergencies.
 * 1. Daylight (primary reference)
 * 2. Night Garden (designed dark theme)
 * Since 2026-12-12 a new install follows the phone ("system" in
 * settings.ts) and paints one of these two.
 * The pre-Tier-2 terminal themes (Midnight/Amber/Matrix) were removed;
 * stored legacy ids migrate to Night Garden via migrateLegacyThemeId().
 */

/**
 * Tier 2 visual direction (frozen 2026-09-27): Daylight is the primary
 * reference, Night Garden the designed dark theme. Tokens transcribed
 * from ~/workspace/nido-visual-audit/mockups/tier2/ (TIER2_NOTES.md
 * Part B). Mapped onto the shared Colors shape so existing semantic
 * slots keep working.
 *
 * 2026-11-01 (tanda S, S-03): a WCAG recomputation over these tokens
 * found the small-text greys and the Daylight amber text colour below
 * AA on the darker surfaces, so the header no longer claims every pair
 * passes. Corrected in place: text.muted and text.dim in both themes
 * (margin values for the 9–10 px text they carry) and Daylight
 * amber.600 (the colour amber text uses in Daylight). text.accentAmber
 * in Daylight stays the icon, border and large-heading amber and is
 * never body or micro text (3.64 at best as text). Night crimson.600
 * keeps its token value; its named small-text uses take crimson.400 in
 * Night instead (PanicButton label, ChatScreen call buttons).
 *
 * 2026-12-12 (UI común, aprobada por Aldo el 2026-12-11): cuatro ajustes
 * medidos. text.muted y text.dim pasan a ser un solo gris terciario
 * (#5A645C en Daylight, 4,9:1 o más sobre los cuatro fondos), los campos
 * ganan border.strong (3:1 o más), y el rojo de relleno de Night pasa a
 * #D43B2D: blanco encima 4,71:1 (antes 4,51) y 3,16:1 contra bg.raised
 * (antes 2,83), así que el botón de peligro se distingue del fondo. El
 * ámbar del icono de aviso en Daylight pasa a #A47224 (3,33:1 sobre
 * bg.sunken, antes 2,90). Aviso y peligro ganan sus fondos suaves
 * (warningSoft, dangerSoft) y el dorado de la casa queda como acento fino
 * (accentGold). El texto rojo de Night sigue siendo crimson.400 #FF8A7A.
 */
export const daylightTheme = {
  id: "daylight" as ThemeId,
  name: "Daylight",
  /** Icono del tema (NidoIcon). Hasta el 2026-12-12 era un emoji. */
  icon: "sun" as IconName,
  description: "Light theme — the primary NIDO look",
  bg: {
    black: L.bgPage,
    terminal: L.bgPage,
    surface: L.bgSurface,
    card: L.bgSurface,
    cardElevated: L.bgRaised,
    cardHover: L.bgSunken,
    input: L.bgSurface,
    subtle: "rgba(21, 32, 26, 0.04)",
    overlay: "rgba(21, 32, 26, 0.45)",
    modalOverlay: "rgba(21, 32, 26, 0.62)",
  },
  border: {
    subtle: L.borderSubtle,
    default: L.borderDefault,
    elevated: L.borderElevated,
    /** Campos y casillas (UI común): 3:1 o más sobre los cuatro fondos. */
    strong: L.borderStrong,
    focus: L.focusRing,
    emerald: "rgba(30, 91, 69, 0.30)",
    cyan: "rgba(30, 91, 69, 0.30)",
    amber: "rgba(164, 114, 36, 0.38)",
    danger: "rgba(180, 35, 24, 0.35)",
    frontier: "rgba(30, 91, 69, 0.40)",
  },
  text: {
    primary: L.textPrimary,
    heading: L.textPrimary,
    secondary: L.textSecondary,
    muted: L.textTertiary,
    dim: L.textTertiary,
    inverse: L.textOnAccent,
    accentEmerald: L.accentText,
    accentCyan: L.accentText,
    accentAmber: L.warningText,
    accentViolet: "#5B4B86",
  },
  nidoIcon: {
    /** NIDO internal icon system v1 (frozen 2026-09-28): exact frozen values. */
    ink: L.iconInk,
    gold: L.iconGold,
  },
  emerald: {
    50: L.accentSoft,
    400: "#2F8A63",
    500: L.accent,
    600: L.accentText,
    900: "#143F31",
    bgSubtle: "rgba(30, 91, 69, 0.12)",
    border: "rgba(30, 91, 69, 0.28)",
  },
  cyan: {
    400: "#2F8A63",
    500: "#1E5B45",
    600: "#174A38",
    bgSubtle: "rgba(30, 91, 69, 0.12)",
    border: "rgba(30, 91, 69, 0.30)",
  },
  frontier: {
    glow: "#1E5B45",
    glowCyan: "#1E5B45",
    badgeBg: "rgba(30, 91, 69, 0.12)",
    badgeBorder: "rgba(30, 91, 69, 0.35)",
    text: "#174A38",
    gradientStart: "#EFECE5",
    gradientEnd: "#F6F4EF",
  },
  amber: {
    400: L.warningIcon,
    500: "#9A6A1F",
    600: L.warningText,
    bgSubtle: "rgba(164, 114, 36, 0.14)",
    border: "rgba(164, 114, 36, 0.36)",
  },
  crimson: {
    400: L.danger,
    500: L.danger,
    600: L.dangerText,
    900: "#5C1A12",
    bgSubtle: "rgba(180, 35, 24, 0.10)",
    border: "rgba(180, 35, 24, 0.35)",
  },
};

export const nightGardenTheme = {
  id: "nightgarden" as ThemeId,
  name: "Night Garden",
  icon: "moon" as IconName,
  description: "Dark theme — designed for low light",
  bg: {
    black: D.bgPage,
    terminal: D.bgPage,
    surface: D.bgSurface,
    card: D.bgSurface,
    cardElevated: D.bgRaised,
    cardHover: "#26322A",
    input: D.bgSunken,
    subtle: "rgba(238, 241, 236, 0.04)",
    overlay: "rgba(0, 0, 0, 0.62)",
    modalOverlay: "rgba(0, 0, 0, 0.72)",
  },
  border: {
    subtle: D.borderSubtle,
    default: D.borderDefault,
    elevated: D.borderElevated,
    /** Campos y casillas (UI común): 3:1 o más sobre los cuatro fondos. */
    strong: D.borderStrong,
    focus: D.focusRing,
    emerald: "rgba(124, 196, 162, 0.35)",
    cyan: "rgba(124, 196, 162, 0.35)",
    amber: "rgba(227, 184, 104, 0.4)",
    danger: "rgba(255, 138, 122, 0.4)",
    frontier: "rgba(124, 196, 162, 0.45)",
  },
  text: {
    primary: D.textPrimary,
    heading: D.textPrimary,
    secondary: D.textSecondary,
    muted: D.textTertiary,
    dim: D.textTertiary,
    inverse: D.textOnAccent,
    accentEmerald: D.accentText,
    accentCyan: D.accentText,
    accentAmber: D.warningText,
    accentViolet: "#BBAAD9",
  },
  nidoIcon: {
    /** NIDO internal icon system v1 (frozen 2026-09-28): exact frozen values. */
    ink: D.iconInk,
    gold: D.iconGold,
  },
  emerald: {
    50: D.accentSoft,
    400: D.accentText,
    500: D.accent,
    600: "#66B08E",
    900: "#1E3A2E",
    bgSubtle: "rgba(124, 196, 162, 0.15)",
    border: "rgba(124, 196, 162, 0.35)",
  },
  cyan: {
    400: "#9AD6B8",
    500: "#7CC4A2",
    600: "#66B08E",
    bgSubtle: "rgba(124, 196, 162, 0.15)",
    border: "rgba(124, 196, 162, 0.3)",
  },
  frontier: {
    glow: "#7CC4A2",
    glowCyan: "#7CC4A2",
    badgeBg: "rgba(124, 196, 162, 0.15)",
    badgeBorder: "rgba(124, 196, 162, 0.4)",
    text: "#C6E6D5",
    gradientStart: "#172019",
    gradientEnd: "#0E1411",
  },
  amber: {
    400: D.warningIcon,
    500: "#D6A24E",
    600: "#B98538",
    bgSubtle: "rgba(227, 184, 104, 0.14)",
    border: "rgba(227, 184, 104, 0.4)",
  },
  crimson: {
    400: D.dangerText,
    500: "#E5574A",
    600: D.danger,
    900: "#3A1D19",
    bgSubtle: "rgba(255, 138, 122, 0.15)",
    border: "rgba(255, 138, 122, 0.4)",
  },
};

export const THEMES = [daylightTheme, nightGardenTheme] as const;

export function getThemeColors(id: ThemeId = "daylight") {
  switch (id) {
    case "daylight":
      return daylightTheme;
    case "nightgarden":
    default:
      return nightGardenTheme;
  }
}

/** Pre-Tier-2 terminal theme ids migrate to Night Garden (dark stays dark). */
export function migrateLegacyThemeId(id: string | undefined): ThemeId {
  if (id === "daylight") return "daylight";
  if (id === "nightgarden") return "nightgarden";
  return "nightgarden";
}

// Default export matching standard tokens
export const colors = daylightTheme;
export type Colors = typeof daylightTheme;
