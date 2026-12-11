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

export const getStyles = (colors: Colors, typography: Typography) => StyleSheet.create({
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  ambientGlowTop: {
    position: "absolute",
    top: -90,
    left: -70,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: colors.cyan.bgSubtle,
    opacity: 0.6,
  },
  ambientGlowTopDeep: {
    backgroundColor: colors.bg.subtle,
    opacity: 0.85,
  },
  ambientGlowBottom: {
    position: "absolute",
    bottom: -110,
    right: -90,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: colors.emerald.bgSubtle,
    opacity: 0.5,
  },
  ambientGlowBottomDeep: {
    backgroundColor: colors.cyan.bgSubtle,
    opacity: 0.7,
  },
  deepResearchBanner: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    backgroundColor: colors.frontier.badgeBg,
    borderBottomWidth: 1,
    borderBottomColor: colors.frontier.badgeBorder,
  },
  deepBannerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  deepBannerIcon: {
    fontFamily: fontFamilies.sans,
    fontSize: 10,
  },
  deepBannerText: {
    ...typography.ui.caption,
    fontSize: 11,
    color: colors.text.secondary,
  },
  loadingBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.emerald.bgSubtle,
    borderBottomWidth: 1,
    borderBottomColor: colors.emerald.border,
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
    backgroundColor: colors.crimson.bgSubtle,
    borderWidth: 1,
    borderColor: colors.crimson.border,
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
  privacyHintText: { ...typography.ui.micro, fontWeight: "400" },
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
  footerGlyph: {
    fontFamily: fontFamilies.sans,
    fontSize: 10,
    lineHeight: 12,
    fontWeight: "700",
  },
  footerBtnLabel: {
    ...typography.ui.micro,
    fontSize: 10,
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
    backgroundColor: colors.amber.bgSubtle,
    borderColor: colors.amber.border,
    borderWidth: 1,
    borderRadius: radii.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  stoppedTag: {
    ...typography.ui.caption,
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
  photoBtn: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  stagedHint: { fontFamily: fontFamilies.sans, fontSize: 12, paddingHorizontal: 4 },
  callRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  callBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  callBtnText: { ...typography.ui.titleSm },
  modeChips: { flexDirection: "row", gap: 8, marginBottom: 8, flexWrap: "wrap" },
  modeChip: {
    minHeight: 44,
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
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.emerald[500],
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    opacity: 0.35,
  },
  sendBtnText: {
    color: colors.text.inverse,
    fontWeight: "800",
    fontFamily: fontFamilies.sans,
    fontSize: 16,
    marginLeft: 2,
  },
  // 0.1.117 (UI nueva): «parar» es tinta, no rojo; el rojo queda solo
  // para emergencias (el envío de emergencia de abajo).
  stopBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.text.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  // Programa bounty, tanda 2: el envío de emergencia junto al de
  // detener — mismo tamaño, carmesí más vivo y la flecha de enviar.
  emergencySendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.crimson[500],
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 6,
  },
  stopBtnText: {
    color: colors.text.inverse,
    fontWeight: "800",
    fontFamily: fontFamilies.sans,
    fontSize: 14,
  },
});

export type ChatScreenStyles = ReturnType<typeof getStyles>;
