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
    fontSize: 12,
    color: colors.text.secondary,
  },
  // Auditoría 0.1.146 (C-01): «Ver mensajes anteriores», 48 de alto.
  loadEarlier: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  loadEarlierText: {
    ...typography.ui.body,
    fontWeight: "600",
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
    paddingVertical: calmSpacing.comfortable,
    gap: 6,
  },
  homeGreeting: { ...typography.ui.body },
  homeTitle: { ...calmType.hero },
  homeSubtitle: { ...typography.ui.subtext, marginTop: 2 },
  homeGuideLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  homeGuideText: { ...typography.ui.subtext, flex: 1 },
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
  assistantBubble: {
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    alignSelf: "flex-start",
    borderBottomLeftRadius: calmRadii.subtle,
    minWidth: 200,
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
  userText: { ...typography.ui.bodyLg },
  suggestions: { alignSelf: "stretch", flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 },
  suggestion: {
    flexGrow: 1,
    flexBasis: "45%",
    minHeight: 118,
    gap: 8,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
  },
  suggestionIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  suggestionTitle: { ...typography.ui.titleSm, fontWeight: "700" },
  suggestionHint: { ...typography.ui.subtext },
  privacyHint: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, marginTop: 6 },
  // Auditoría UI (2026-12-15): con letra grande del sistema la frase de
  // privacidad no cabe en una línea; antes se salía por los lados.
  privacyHintText: { ...typography.ui.micro, fontWeight: "400", flexShrink: 1, textAlign: "center" },
  bubbleHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  bubbleRoleLabel: {
    ...typography.ui.caption,
    fontWeight: "600",
    letterSpacing: 0.5,
  },
  userRoleLabel: {
    color: colors.text.secondary,
  },
  assistantRoleLabel: {
    color: colors.text.secondary,
  },
  copyIcon: {
    fontFamily: fontFamilies.sans,
    fontSize: 14,
    paddingHorizontal: 4,
  },
  bubbleFooter: {
    flexDirection: "row",
    alignItems: "center",
    // Auditoría de UI 2026-12-15: con «Útil», «Reportada», «Parar» y el
    // botón de razonamiento a la vez, la fila medía más que la respuesta
    // en un teléfono de 360 dp y «Copiar» quedaba fuera de la pantalla.
    // La fila baja a una segunda línea en vez de salirse, como en PC.
    flexWrap: "wrap",
    rowGap: 6,
    gap: 6,
    marginTop: 6,
    paddingTop: 2,
    borderTopWidth: 0,
  },
  footerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 12,
    borderRadius: radii.xs,
    borderWidth: 1,
  },
  footerBtnLabel: {
    ...typography.ui.micro,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.2,
  },
  reasoningText: {
    fontFamily: fontFamilies.sans,
    fontSize: 12,
    fontStyle: "italic",
    lineHeight: 17,
    borderLeftWidth: 2,
    paddingLeft: 8,
    marginBottom: 8,
  },
  footerSpacer: {
    flex: 1,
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
  stagedText: { flexShrink: 1, fontFamily: fontFamilies.sans, fontSize: 14, fontWeight: "600" },
  stagedDismiss: { padding: 4 },
  photoThumb: { width: 36, height: 36, borderRadius: 8 },
  photoBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  stagedHint: { fontFamily: fontFamilies.sans, fontSize: 12, paddingHorizontal: 4 },
  callRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  callBtn: { minHeight: 48, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  callBtnText: { ...typography.ui.titleSm },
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
  modeChipText: { ...typography.ui.subtext, fontWeight: "600" },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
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
    paddingHorizontal: 6,
    paddingVertical: 8,
    ...typography.ui.body,
    fontSize: 16,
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
  sendBtnText: {
    color: k.buttonPrimaryText,
    fontWeight: "800",
    fontFamily: fontFamilies.sans,
    fontSize: 16,
    marginLeft: 2,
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
    fontSize: 14,
  },
});
};

export type ChatScreenStyles = ReturnType<typeof getStyles>;
