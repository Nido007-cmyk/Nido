/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Estilos de NidoScreen.tsx.
 */

import { StyleSheet } from "react-native";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { calmSpacing, calmRadii, calmShadows } from "./theme/calm";
import { fontFamilies } from "./theme/typography";
import { kitColors } from "./kit/colors";
import { scaledFont } from "./theme/scaledFont";

export const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg.black },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: calmSpacing.comfortable,
    paddingVertical: calmSpacing.cozy,
  },
  // El mismo título que Emergencia, Biblioteca y Ajustes.
  screenTitle: { ...typography.ui.headline, color: colors.text.heading, flex: 1 },
  title: { ...typography.ui.titleLg, color: colors.text.primary },
  peerTitleWrap: { flex: 1, marginHorizontal: calmSpacing.tight },
  peerName: { ...typography.ui.titleSm, color: colors.text.primary },
  peerSub: { ...typography.ui.caption, color: colors.text.muted },
  v5Warning: { ...typography.ui.caption, color: k.dangerText, paddingHorizontal: calmSpacing.comfortable, paddingBottom: calmSpacing.tight },
  timerBtn: {
    marginLeft: calmSpacing.tight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border.default,
  },
  timerBtnText: { ...typography.ui.caption, color: colors.text.secondary },
  timerPicker: {
    paddingHorizontal: calmSpacing.comfortable,
    paddingVertical: calmSpacing.tight,
    backgroundColor: colors.bg.terminal,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.subtle,
  },
  timerPickerTitle: { ...typography.ui.caption, color: colors.text.heading, fontWeight: "700" },
  timerChips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 8 },
  timerChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border.default,
  },
  timerChipActive: { backgroundColor: k.accentSoft, borderColor: k.accent },
  timerChipText: { ...typography.ui.caption, color: colors.text.secondary },
  timerChipTextActive: { color: k.accentText, fontWeight: "700" },
  timerPickerHint: { ...typography.ui.caption, color: colors.text.muted },
  linkBar: {
    paddingHorizontal: calmSpacing.comfortable,
    paddingVertical: calmSpacing.tight,
    backgroundColor: colors.bg.terminal,
  },
  linkStatus: { ...typography.ui.caption, color: colors.text.secondary, flexShrink: 1 },
  noticeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: calmSpacing.tight,
    backgroundColor: colors.bg.card,
    paddingHorizontal: calmSpacing.comfortable,
    paddingVertical: calmSpacing.cozy,
  },
  notice: {
    ...typography.ui.caption,
    color: colors.text.primary,
    flexShrink: 1,
  },
  unverifiedBanner: {
    backgroundColor: colors.bg.card,
    paddingHorizontal: calmSpacing.comfortable,
    paddingVertical: calmSpacing.cozy,
    gap: calmSpacing.cozy,
  },
  unverifiedBannerText: {
    ...typography.ui.caption,
    color: colors.text.primary,
  },
  // FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): banner de alerta para
  // almacenamiento de revocaciones corrupto.
  batteryHint: {
    backgroundColor: k.warningSoft,
    borderLeftWidth: 4,
    borderLeftColor: k.warningIcon,
    paddingHorizontal: calmSpacing.comfortable,
    paddingVertical: calmSpacing.cozy,
    gap: 6,
  },
  batteryHintTitle: { ...typography.ui.body, fontWeight: "700", color: k.warningText },
  batteryHintBody: { ...typography.ui.caption, color: colors.text.secondary },
  batteryHintRow: { flexDirection: "row", gap: 10, alignItems: "center", flexWrap: "wrap" },
  batteryHintButton: {
    backgroundColor: k.buttonPrimaryBg,
    paddingHorizontal: calmSpacing.comfortable,
    borderRadius: 9999,
    minHeight: 48,
    justifyContent: "center",
  },
  batteryHintButtonText: { ...typography.ui.caption, fontWeight: "700", color: k.buttonPrimaryText },
  batteryHintLater: { paddingHorizontal: 12, minHeight: 48, justifyContent: "center" },
  batteryHintLaterText: { ...typography.ui.caption, color: colors.text.secondary, fontWeight: "600" },
  revocationAlert: {
    backgroundColor: k.dangerSoft,
    borderLeftWidth: 4,
    borderLeftColor: k.danger,
    paddingHorizontal: calmSpacing.comfortable,
    paddingVertical: calmSpacing.cozy,
    gap: 8,
  },
  revocationAlertTitle: {
    ...typography.ui.body,
    fontWeight: "700",
    color: k.dangerText,
  },
  revocationAlertBody: {
    ...typography.ui.caption,
    color: k.dangerText,
  },
  revocationAlertButton: {
    backgroundColor: k.buttonDangerBg,
    paddingHorizontal: calmSpacing.comfortable,
    paddingVertical: calmSpacing.cozy,
    borderRadius: 9999,
    alignItems: "center",
    minHeight: 48,
    justifyContent: "center",
  },
  revocationAlertButtonText: {
    ...typography.ui.body,
    fontWeight: "700",
    color: k.buttonDangerText,
  },
  // La fila de pestañas (control segmentado) vive en NidoTabBar
  // desde la 0.1.89, con sus estilos.
  body: { padding: calmSpacing.comfortable, gap: calmSpacing.comfortable },
  card: {
    ...calmShadows.none,
    backgroundColor: colors.bg.card,
    borderRadius: calmRadii.soft,
    padding: calmSpacing.comfortable,
    gap: calmSpacing.cozy,
    alignItems: "center",
  },
  // Calm Agent: empty state card with mascot, centered content
  emptyCard: {
    paddingVertical: calmSpacing.spacious,
    gap: calmSpacing.comfortable,
  },
  /** Bajo la mascota, que va centrada. */
  emptyText: { alignSelf: "center", textAlign: "center" },
  cardTitle: { ...typography.ui.titleSm, color: colors.text.primary, alignSelf: "flex-start" },
  paragraph: { ...typography.ui.body, color: colors.text.secondary, alignSelf: "flex-start" },
  error: { ...typography.ui.body, color: k.dangerText, alignSelf: "flex-start" },
  qrBox: {
    backgroundColor: "#fff",
    borderRadius: calmRadii.subtle,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: calmSpacing.cozy,
  },
  fingerprint: {
    ...typography.mono.base,
    color: colors.text.primary,
    textAlign: "center",
    letterSpacing: 1,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.bg.card,
    borderRadius: calmRadii.soft,
    padding: calmSpacing.comfortable,
    gap: calmSpacing.cozy,
  },
  contactRowStatic: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    paddingVertical: calmSpacing.cozy,
    gap: calmSpacing.cozy,
    alignSelf: "stretch",
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  peerTitleRow: { flexDirection: "row", alignItems: "center", gap: 6, justifyContent: "center" },
  linkErrorRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  // F-2: pantalla honesta de pérdida de identidad P2P.
  keyLossBody: { padding: calmSpacing.airy, gap: calmSpacing.comfortable },
  keyLossTitle: { ...typography.ui.titleLg, color: colors.text.primary },
  keyLossText: { ...typography.ui.body, color: colors.text.secondary },
  keyLossMeta: { ...typography.ui.caption, color: colors.text.muted },
  keyLossButton: {
    backgroundColor: k.buttonPrimaryBg,
    borderRadius: calmRadii.soft,
    paddingVertical: calmSpacing.comfortable,
    alignItems: "center",
    marginTop: calmSpacing.cozy,
  },
  keyLossButtonDisabled: { opacity: 0.6 },
  keyLossButtonText: { ...typography.ui.body, color: k.buttonPrimaryText, fontWeight: "600" },
  // minWidth: suelo para que la fila de acciones de ContactsTab no
  // exprima el nombre/estado hasta una columna de un carácter (los
  // botones no encogen; el texto es el único hijo flexible).
  contactInfo: { flex: 1, minWidth: 0 },
  contactCard: {
    alignSelf: "stretch",
    gap: calmSpacing.cozy,
    paddingVertical: calmSpacing.comfortable,
    borderTopWidth: 1,
    borderTopColor: colors.border.default,
  },
  contactHeader: { flexDirection: "row", alignItems: "center", gap: calmSpacing.cozy },
  contactAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: k.fieldBg,
  },
  contactAvatarText: { ...typography.ui.title, color: colors.text.primary, fontWeight: "700" },
  contactStatusRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  contactKey: { ...typography.ui.caption, color: colors.text.muted, fontFamily: "monospace" },
  contactActions: { flexDirection: "row", flexWrap: "wrap", gap: calmSpacing.tight },
  contactDanger: { paddingTop: calmSpacing.tight },
  contactBtnQuiet: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.border.default, minHeight: 48 },
  contactBtnQuietText: { color: colors.text.primary },
  contactBtnNoIndent: { marginLeft: 0, minHeight: 48 },
  contactName: { ...typography.ui.body, color: colors.text.primary, fontWeight: "600" },
  contactSub: { ...typography.ui.caption, color: colors.text.muted },
  chevron: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 20), color: colors.text.muted },
  primaryBtn: {
    backgroundColor: k.buttonPrimaryBg,
    minHeight: 48,
    justifyContent: "center",
    borderRadius: calmRadii.soft,
    paddingVertical: calmSpacing.cozy,
    paddingHorizontal: calmSpacing.airy,
    alignItems: "center",
    alignSelf: "stretch",
  },
  primaryBtnText: { ...typography.ui.body, color: k.buttonPrimaryText, fontWeight: "600" },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: calmRadii.soft,
    paddingVertical: calmSpacing.cozy,
    paddingHorizontal: calmSpacing.comfortable,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: calmSpacing.tight,
  },
  secondaryBtnText: { ...typography.ui.body, color: colors.text.secondary },
  smallBtn: {
    backgroundColor: k.buttonPrimaryBg,
    minHeight: 48,
    justifyContent: "center",
    borderRadius: calmRadii.subtle,
    paddingVertical: calmSpacing.tight,
    paddingHorizontal: calmSpacing.comfortable,
  },
  smallBtnText: { ...typography.ui.caption, color: k.buttonPrimaryText, fontWeight: "600" },
  btnDisabled: { opacity: 0.5 },
  revokeBtn: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: k.danger,
    marginLeft: calmSpacing.tight,
  },
  revokeBtnText: { color: k.dangerText },
  input: {
    ...typography.ui.body,
    color: colors.text.primary,
    backgroundColor: k.fieldBg,
    borderRadius: calmRadii.soft,
    paddingHorizontal: calmSpacing.comfortable,
    paddingVertical: calmSpacing.cozy,
    minHeight: 48,
    borderWidth: 1,
    borderColor: k.fieldBorder,
  },
  pairInput: { alignSelf: "stretch", minHeight: 80, textAlignVertical: "top" },
  // UNIT B (R2): modal de desambiguación de emparejamiento.
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.bg.modalOverlay,
    alignItems: "center",
    justifyContent: "center",
    padding: calmSpacing.airy,
  },
  modalCard: {
    ...calmShadows.none,
    backgroundColor: colors.bg.surface,
    borderRadius: calmRadii.gentle,
    padding: calmSpacing.airy,
    gap: calmSpacing.cozy,
    width: "100%",
    maxWidth: 420,
    borderWidth: 1,
    borderColor: colors.border.subtle,
  },
  modalTitle: { ...typography.ui.titleSm, color: colors.text.primary },
  modalLabel: { ...typography.ui.caption, color: colors.text.secondary, marginTop: calmSpacing.tight },
  monoLine: {
    ...typography.ui.caption,
    color: colors.text.muted,
    fontFamily: "monospace",
  },
  dangerBtn: { backgroundColor: k.buttonDangerBg },
  dangerBtnText: { color: k.buttonDangerText },
  modalCancelBtn: { paddingVertical: calmSpacing.cozy, alignItems: "center" },
  modalCancelText: { ...typography.ui.body, color: colors.text.secondary },
  chatList: { padding: calmSpacing.comfortable, gap: calmSpacing.cozy },
  bubble: {
    maxWidth: "80%",
    borderRadius: 9999,
    paddingHorizontal: calmSpacing.comfortable,
    paddingVertical: calmSpacing.cozy,
    minHeight: 44,
    justifyContent: "center",
  },
  bubbleIn: { alignSelf: "flex-start", backgroundColor: colors.bg.card },
  bubbleOut: { alignSelf: "flex-end", backgroundColor: k.accent },
  bubbleText: { ...typography.ui.body, color: colors.text.primary },
  bubbleTextOut: { color: k.textOnAccent },
  bubbleMetaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 4, marginTop: 2 },
  bubbleMeta: { ...typography.ui.caption, color: colors.text.muted, textAlign: "right" },
  bubbleMetaOut: { color: k.textOnAccent, opacity: 0.85 },
  translated: { marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border.default },
  translatedNote: { ...typography.ui.caption, color: colors.text.muted },
  // N6 §10: acción explícita de reintento en mensajes 'failed'.
  retryAction: {
    marginTop: calmSpacing.tight,
    alignSelf: "flex-end",
    paddingVertical: calmSpacing.tight,
    paddingHorizontal: calmSpacing.cozy,
    borderRadius: calmRadii.pill,
    borderWidth: 1,
    borderColor: colors.border.subtle,
  },
  // El punto de un mensaje se abre en el mapa: 48 de alto, como todo control.
  mapAction: {
    marginTop: calmSpacing.tight,
    alignSelf: "flex-start",
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: calmSpacing.comfortable,
    borderRadius: calmRadii.pill,
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.bg.cardElevated,
  },
  retryActionText: { ...typography.ui.caption, color: colors.text.primary, fontWeight: "600" },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    padding: calmSpacing.cozy,
    gap: calmSpacing.cozy,
    borderTopWidth: 1,
    borderTopColor: colors.border.subtle,
  },
  // Ocupa lo que deja el botón: sin esto medía lo que su texto y dejaba media fila vacía.
  composerInput: { flex: 1, maxHeight: 140 },
  sendBtn: {
    backgroundColor: k.buttonPrimaryBg,
    borderRadius: calmRadii.pill,
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: { opacity: 0.4 },
});
};

export type NidoScreenStyles = ReturnType<typeof getStyles>;
