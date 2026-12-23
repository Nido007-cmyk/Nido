/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Estilos de ChatScreen.
 */

import { StyleSheet } from "react-native";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { spacing, radii } from "./theme/spacing";
import { calmSpacing, calmRadii, calmType, calmShadows } from "./theme/calm";
import { fontFamilies } from "./theme/typography";
import { kitColors } from "./kit/colors";
import { SPARE, TOUCH } from "./kit/theme";
import { scaledFont } from "./theme/scaledFont";

// UI común (fase 2, chat): los colores con significado salen de los tokens
// del kit (acento, aviso, peligro y botones), no de la paleta suelta.
export const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  // Montada sin verse: la conversación de NIDO mientras su punto está en el mapa.
  hidden: {
    display: "none",
  },
  deepResearchBanner: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    backgroundColor: k.accentSoft,
    borderBottomWidth: 1,
    borderBottomColor: k.accent,
  },
  deepBannerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  // Auditoría UI (2026-12-15): la frase de las tres etapas mide más que
  // la pantalla (366 px en inglés y 455 en español a 360 dp); sin
  // encogerse se cortaba por la derecha. Ahora envuelve a dos líneas.
  deepBannerText: {
    ...typography.ui.caption,
    flexShrink: 1,
    fontSize: scaledFont(typography, 12),
    color: colors.text.secondary,
    ...SPARE,
  },
  // Auditoría 0.1.146 (C-01): «Ver mensajes anteriores», 48 de alto.
  chatFull: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  chatFullText: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 13), lineHeight: scaledFont(typography, 18) },
  chatTrimmed: { paddingHorizontal: spacing.md, paddingVertical: spacing.md, textAlign: "center" },
  loadEarlier: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  loadEarlierText: {
    ...typography.ui.body,
    fontWeight: "600",
    ...SPARE,
  },
  loadingBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: k.accentSoft,
    borderBottomWidth: 1,
    borderBottomColor: k.borderDefault,
  },
  loadingBannerText: {
    ...typography.ui.caption,
    color: colors.text.secondary,
    fontWeight: "500",
    ...SPARE,
  },
  list: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  listEmpty: { flexGrow: 1 },
  // Calm Agent empty state: warm welcome with mascot
  emptyState: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: calmSpacing.cozy,
    paddingVertical: calmSpacing.cozy,
    alignItems: "center",
  },
  homeTexts: { alignSelf: "stretch", alignItems: "center" },
  homeGreeting: { ...typography.ui.body, fontSize: scaledFont(typography, 18), lineHeight: scaledFont(typography, 26), textAlign: "center", ...SPARE },
  homeTitle: { ...calmType.hero, fontSize: scaledFont(typography, calmType.hero.fontSize), lineHeight: scaledFont(typography, calmType.hero.lineHeight), textAlign: "center", ...SPARE },
  homeGuideLink: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6, paddingHorizontal: 12 },
  homeGuideText: { ...typography.ui.subtext, flexShrink: 1, ...SPARE },
  homeGuideLead: { fontWeight: "700" },
  bubble: {
    paddingVertical: calmSpacing.cozy,
    paddingHorizontal: calmSpacing.comfortable,
    borderRadius: calmRadii.bubble,
    maxWidth: "75%",
    gap: calmSpacing.tight,
    // No decorative shadows (research: hairlines over shadows)
    ...calmShadows.none,
  },
  userBubble: {
    // (backgroundColor set inline at the usage site)
    alignSelf: "flex-end",
    borderRadius: 22,
    borderBottomRightRadius: 6,
    paddingVertical: 11,
    maxWidth: "78%",
  },
  // Professional asymmetric design: assistant messages flow full-width
  // without a bubble (ChatGPT/Claude convention). Generous vertical
  // rhythm, no chrome.
  assistantContainer: {
    paddingVertical: calmSpacing.cozy,
    paddingHorizontal: calmSpacing.tight,
    maxWidth: "100%",
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
  },
  /** Mientras trabaja, la mascota es más alta que la línea que la acompaña. */
  assistantBusy: { alignItems: "center" },
  assistantBody: { flex: 1, minWidth: 0 },
  safetyCard: {
    backgroundColor: k.dangerSoft,
    borderWidth: 1,
    borderColor: k.danger,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  userBody: {},
  // La burbuja mide lo que su texto: sin el punto de sobra podía perder la última palabra.
  userText: { ...typography.ui.bodyLg, ...SPARE },
  suggestions: { alignSelf: "stretch", flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 18 },
  suggestion: {
    flexGrow: 1,
    flexBasis: "45%",
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  suggestionIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  suggestionTitle: { ...typography.ui.subtext, color: colors.text.primary, fontWeight: "700", flex: 1 },
  privacyHint: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, marginTop: 6 },
  // Auditoría UI (2026-12-15): con letra grande del sistema la frase de
  // privacidad no cabe en una línea; antes se salía por los lados.
  privacyHintText: { ...typography.ui.micro, fontWeight: "400", flexShrink: 1, textAlign: "center", ...SPARE },
  bubbleFooter: {
    flexDirection: "row",
    alignItems: "center",
    // Auditoría de UI 2026-12-15: con «Útil», «Reportada», «Parar» y el
    // botón de razonamiento a la vez, la fila medía más que la respuesta
    // en un teléfono de 360 dp y «Copiar» quedaba fuera de la pantalla.
    // La fila baja a una segunda línea en vez de salirse, como en PC.
    flexWrap: "wrap",
    marginTop: 4,
    // El icono, y no el borde de su zona táctil, se alinea con el texto.
    marginLeft: -10,
  },
  footerBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    // Auditoría 2026-12-15 (MA7): 40 + 4 de hitSlop por lado = 48 de zona táctil.
    minHeight: TOUCH - 8,
    minWidth: TOUCH - 8,
    paddingHorizontal: 10,
    borderRadius: 9999,
  },
  footerBtnLabel: {
    ...typography.ui.micro,
    fontSize: scaledFont(typography, 12),
    fontWeight: "600",
    letterSpacing: 0.2,
    ...SPARE,
  },
  reasoningText: {
    fontFamily: fontFamilies.sans,
    fontSize: scaledFont(typography, 12),
    fontStyle: "italic",
    lineHeight: scaledFont(typography, 17),
    borderLeftWidth: 2,
    paddingLeft: 8,
    marginBottom: 8,
  },
  groundingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "stretch",
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  groundingBadgeText: {
    ...typography.ui.subtext,
    fontWeight: "700",
    flexShrink: 1,
    ...SPARE,
  },
  stoppedBadge: {
    marginTop: 4,
    alignSelf: "flex-start",
    backgroundColor: k.warningSoft,
    borderColor: k.warningIcon,
    borderWidth: 1,
    borderRadius: radii.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  // Auditoría UI (2026-12-15): los avisos de respuesta cortada son frases
  // largas junto a un icono; sin encogerse se salían de la burbuja.
  stoppedTag: {
    ...typography.ui.caption,
    flexShrink: 1,
    color: colors.text.secondary,
    fontWeight: "600",
    ...SPARE,
  },
  retryBtn: {
    marginTop: 8,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  retryBtnText: {
    ...typography.ui.body,
    fontWeight: "600",
    ...SPARE,
  },
  stoppedBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  inputContainer: {
    borderTopWidth: 1,
    borderTopColor: colors.border.default,
    backgroundColor: colors.bg.cardElevated,
    paddingHorizontal: spacing.md,
    paddingTop: 8,
    paddingBottom: 10,
  },
  stagedWrap: { marginBottom: 6, gap: 4 },
  stagedRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  stagedChip: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  stagedText: { flexShrink: 1, fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 14), fontWeight: "600", ...SPARE },
  stagedDismiss: { padding: 4 },
  photoThumb: { width: 36, height: 36, borderRadius: 8 },
  photoBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  stagedHint: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 12), paddingHorizontal: 4 },
  callRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  callBtn: { minHeight: 48, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  callBtnText: { ...typography.ui.titleSm, ...SPARE },
  modeChips: { flexDirection: "row", gap: 8, marginBottom: 8, flexWrap: "wrap" },
  modeChip: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    maxWidth: "70%",
  },
  modeChipText: { ...typography.ui.subtext, fontWeight: "600", ...SPARE },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 28,
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 6,
    ...calmShadows.whisper,
  },
  input: {
    flex: 1,
    color: colors.text.primary,
    borderColor: "transparent",
    borderWidth: 0,
    backgroundColor: "transparent",
    // Lo justo para que «Pregunta lo que sea…» quepa en una línea en 360 dp.
    paddingHorizontal: 4,
    paddingVertical: 8,
    ...typography.ui.body,
    fontSize: scaledFont(typography, 16),
    maxHeight: 120,
    textAlignVertical: "center",
  },
  sendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: k.buttonPrimaryBg,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    opacity: 0.35,
  },
  // 0.1.117 (UI nueva): «parar» es tinta, no rojo; el rojo queda solo
  // para emergencias (el envío de emergencia de abajo).
  stopBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.text.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  // Programa bounty, tanda 2: el envío de emergencia junto al de
  // detener — mismo tamaño, carmesí más vivo y la flecha de enviar.
  emergencySendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: k.buttonDangerBg,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 6,
  },
  stopBtnText: {
    color: k.bgPage,
    fontWeight: "800",
    fontFamily: fontFamilies.sans,
    fontSize: scaledFont(typography, 14),
  },
});
};

export type ChatScreenStyles = ReturnType<typeof getStyles>;
