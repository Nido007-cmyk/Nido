/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * PackShareCard — Calm Agent UI for P2P pack sharing.
 *
 * Shows:
 * - Pack name and size
 * - Peer identity (sender or receiver)
 * - Transfer direction and progress
 * - State-appropriate actions (Accept/Decline/Cancel/Retry)
 *
 * Follows the Calm Agent design language: no technical jargon,
 * clear states, gentle actions.
 */

import React, { useMemo } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { type DisplayLang, displayLang, formatBytes } from "../../../utils/safeFormat";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../theme";
import { kitColors } from "../../kit/colors";
import type { Colors } from "../../theme/colors";
import { spacing, radii } from "../../theme/spacing";
import { NidoIcon } from "../icons/NidoIcon";
import type { PackTransferInfo } from "../../../p2p/packShareService";
import { SPARE } from "../../kit/theme";

interface Props {
  transfer: PackTransferInfo;
  peerName: string;
  onAccept?: () => void;
  onDecline?: () => void;
  onCancel?: () => void;
  onRetry?: () => void;
  processing?: boolean;
}

export function PackShareCard({
  transfer,
  peerName,
  onAccept,
  onDecline,
  onCancel,
  onRetry,
  processing = false,
}: Props) {
  const { colors, typography: typo } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors), [colors]);
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);

  const isSender = transfer.direction === "send";
  const progressPct = Math.round(transfer.progress * 100);

  const stateLabel = useMemo(() => {
    if (transfer.waiting) return t("packshare.waiting");
    switch (transfer.state) {
      case "offered":
        return isSender ? t("packshare.sentOffer") : t("packshare.receivedOffer");
      case "sending":
        return t("packshare.sending");
      case "receiving":
        return t("packshare.receiving");
      case "verifying":
        return t("packshare.verifying");
      case "complete":
        return t("packshare.complete");
      case "declined":
        return t("packshare.declined");
      case "cancelled":
        return t("packshare.cancelled");
      case "failed":
        return t("packshare.failed");
      default:
        return transfer.state;
    }
  }, [transfer.state, transfer.waiting, isSender, t]);

  const showProgress = transfer.state === "sending" || transfer.state === "receiving";
  const showAcceptDecline = transfer.state === "offered" && !isSender && onAccept && onDecline;
  const showCancel = (transfer.state === "offered" && isSender) ||
    transfer.state === "sending" || transfer.state === "receiving";
  const showRetry = transfer.state === "failed" && onRetry;

  const dotColor = useMemo(() => {
    switch (transfer.state) {
      case "offered": return kc.warningText;
      case "sending":
      case "receiving":
      case "verifying": return kc.accentText;
      case "complete": return kc.accentText;
      case "failed": return kc.dangerText;
      default: return colors.text.dim;
    }
  }, [transfer.state, colors]);

  return (
    <View style={styles.card} testID={`packshare-card-${transfer.sessionId}`}>
      <View style={styles.header}>
        <NidoIcon name={isSender ? "external" : "download"} size={20} color={colors.text.secondary} />
        <View style={styles.headerText}>
          <Text style={[typo.ui.body, styles.packName]} numberOfLines={1}>
            {transfer.packName}
          </Text>
          <Text style={[typo.ui.caption, styles.peerLine]} numberOfLines={1}>
            {isSender
              ? t("packshare.toPeer", { peer: peerName })
              : t("packshare.fromPeer", { peer: peerName })}
          </Text>
        </View>
        <Text style={[typo.ui.caption, styles.size]}>{formatBytes(transfer.sizeBytes, lang)}</Text>
      </View>

      <View style={styles.stateRow}>
        <View style={[styles.stateDot, { backgroundColor: dotColor }]} />
        <Text style={[typo.ui.caption, styles.stateLabel]}>{stateLabel}</Text>
        {showProgress && <Text style={[typo.ui.caption, styles.progressText]}>{progressPct}%</Text>}
      </View>

      {showProgress && (
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
        </View>
      )}

      {transfer.state === "failed" && (transfer.errorCode || transfer.error) && (
        <Text style={[typo.ui.caption, styles.errorText]}>
          {transfer.errorCode ? t(`packshare.error.${transfer.errorCode}`) : transfer.error}
        </Text>
      )}

      {(showAcceptDecline || showCancel || showRetry) && (
        <View style={styles.actions}>
          {showAcceptDecline && (
            <>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("packshare.accept")}
                style={[styles.button, styles.acceptButton]}
                onPress={onAccept}
                disabled={processing}
                testID={`packshare-accept-${transfer.sessionId}`}
              >
                <Text style={[typo.ui.body, styles.acceptText]}>{t("packshare.accept")}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("packshare.decline")}
                style={[styles.button, styles.declineButton]}
                onPress={onDecline}
                disabled={processing}
                testID={`packshare-decline-${transfer.sessionId}`}
              >
                <Text style={[typo.ui.body, styles.declineText]}>{t("packshare.decline")}</Text>
              </TouchableOpacity>
            </>
          )}
          {showCancel && onCancel && (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("packshare.cancel")}
              style={[styles.button, styles.cancelButton]}
              onPress={onCancel}
              disabled={processing}
              testID={`packshare-cancel-${transfer.sessionId}`}
            >
              <Text style={[typo.ui.body, styles.cancelText]}>{t("packshare.cancel")}</Text>
            </TouchableOpacity>
          )}
          {showRetry && (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("packshare.retry")}
              style={[styles.button, styles.retryButton]}
              onPress={onRetry}
              disabled={processing}
              testID={`packshare-retry-${transfer.sessionId}`}
            >
              <Text style={[typo.ui.body, styles.retryText]}>{t("packshare.retry")}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

function getStyles(colors: Colors) {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    card: {
      backgroundColor: colors.bg.card,
      borderRadius: radii.lg,
      padding: spacing.md,
      marginBottom: spacing.sm,
      borderWidth: 1,
      borderColor: colors.border.default,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: spacing.sm,
    },
    headerText: {
      flex: 1,
      marginLeft: spacing.sm,
      marginRight: spacing.sm,
    },
    packName: {
      color: colors.text.primary,
      fontWeight: "600",
    },
    peerLine: {
      color: colors.text.secondary,
      marginTop: 2,
    },
    size: {
      color: colors.text.secondary,
      ...SPARE,
    },
    stateRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: spacing.xs,
    },
    stateDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      marginRight: spacing.xs,
    },
    stateLabel: {
      color: colors.text.secondary,
      flex: 1,
    },
    progressText: {
      color: colors.text.primary,
      fontWeight: "600",
      ...SPARE,
    },
    progressBar: {
      height: 6,
      backgroundColor: colors.bg.subtle,
      borderRadius: 3,
      overflow: "hidden",
      marginVertical: spacing.xs,
    },
    progressFill: {
      height: "100%",
      backgroundColor: k.buttonPrimaryBg,
      borderRadius: 3,
    },
    errorText: {
      color: k.dangerText,
      marginTop: spacing.xs,
    },
    actions: {
      flexDirection: "row",
      marginTop: spacing.sm,
      gap: spacing.sm,
    },
    button: {
      flex: 1,
      paddingVertical: spacing.sm,
      borderRadius: radii.md,
      alignItems: "center",
    },
    acceptButton: {
      backgroundColor: k.buttonPrimaryBg,
      minHeight: 48,
      justifyContent: "center",
    },
    acceptText: {
      color: k.buttonPrimaryText,
      fontWeight: "600",
      ...SPARE,
    },
    declineButton: {
      backgroundColor: colors.bg.card,
      borderWidth: 1,
      borderColor: colors.border.default,
      minHeight: 48,
      justifyContent: "center",
    },
    declineText: {
      color: colors.text.primary,
      ...SPARE,
    },
    cancelButton: {
      backgroundColor: colors.bg.card,
      borderWidth: 1,
      borderColor: colors.border.default,
      minHeight: 48,
      justifyContent: "center",
    },
    cancelText: {
      color: colors.text.secondary,
      ...SPARE,
    },
    retryButton: {
      backgroundColor: k.buttonPrimaryBg,
      minHeight: 48,
      justifyContent: "center",
    },
    retryText: {
      color: k.buttonPrimaryText,
      fontWeight: "600",
      ...SPARE,
    },
  });
}
