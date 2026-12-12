/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useMemo } from "react";
import { View, Text, StyleSheet } from "react-native";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { useTranslation } from "react-i18next";
import { NidoIcon } from "./icons/NidoIcon";
import { diagnose } from "./modelLoadDiagnosis";
import { Button, fontFace, radius, space, useKit, type Kit } from "../kit";

export interface ModelLoadErrorCardProps {
  error: string;
  onOpenSettings?: () => void;
  onRelaunchWizard?: () => void;
  onRetry?: () => void;
}

export function ModelLoadErrorCard({
  error,
  onOpenSettings,
  onRelaunchWizard,
  onRetry,
}: ModelLoadErrorCardProps) {
  const kit = useKit();
  const styles = useMemo(() => getStyles(kit), [kit]);
  const { t } = useTranslation();
  const diagnosis = diagnose(error, t);

  const handleAction = (callback?: () => void) => {
    impact(ImpactFeedbackStyle.Light);
    callback?.();
  };

  // Storage and memory are both actionable local-resource issues:
  // warning treatment, never the generic danger framing.
  const isResourceIssue = diagnosis.category === "memory" || diagnosis.category === "storage";
  const isMemory = diagnosis.category === "memory";
  const toneText = isResourceIssue ? kit.c.warningText : kit.c.dangerText;

  // UI común (fase 2, chat): la tarjeta usa el kit. Título en letra normal
  // (antes en mayúsculas, que se lee peor y el lector de pantalla deletrea),
  // sin la etiqueta técnica con el código de error, y los tres atajos son Button.
  return (
    <View
      style={[styles.container, isResourceIssue ? styles.warningTone : styles.dangerTone]}
      accessibilityRole="alert"
    >
      <View style={styles.header}>
        {isMemory ? (
          <Text style={styles.icon}>⚡</Text>
        ) : (
          <NidoIcon name="warning" size={18} color={toneText} />
        )}
        <Text style={[styles.title, { color: toneText }]} accessibilityRole="header">
          {diagnosis.title}
        </Text>
      </View>

      <Text style={styles.detailText}>{diagnosis.detail}</Text>
      <View style={styles.recommendationBox}>
        <Text style={styles.recommendationLabel}>{t("modelLoadErrorCard.actionRequired")}</Text>
        <Text style={styles.recommendationText}>{diagnosis.recommendation}</Text>
      </View>

      <View style={styles.actionsRow}>
        {onRetry && (
          <Button label={t("common.retry")} icon="refresh" onPress={() => handleAction(onRetry)} style={styles.action} />
        )}
        {onOpenSettings && (
          <Button
            label={t("modelLoadErrorCard.settings")}
            icon="settings"
            variant="secondary"
            onPress={() => handleAction(onOpenSettings)}
            style={styles.action}
          />
        )}
        {onRelaunchWizard && (
          <Button
            label={t("modelLoadErrorCard.setupWizard")}
            icon="wizard"
            variant="secondary"
            onPress={() => handleAction(onRelaunchWizard)}
            style={styles.action}
          />
        )}
      </View>
    </View>
  );
}

const getStyles = (kit: Kit) => StyleSheet.create({
  container: {
    marginHorizontal: space[4],
    marginVertical: space[2],
    padding: space[4],
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: space[3],
  },
  warningTone: {
    borderColor: kit.c.warningIcon,
    backgroundColor: kit.c.warningSoft,
  },
  dangerTone: {
    borderColor: kit.c.danger,
    backgroundColor: kit.c.dangerSoft,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
  },
  icon: {
    ...fontFace("sans", 400),
    fontSize: 16,
  },
  title: {
    ...kit.text("title"),
    flexShrink: 1,
  },
  detailText: {
    ...kit.text("body"),
    color: kit.c.textPrimary,
  },
  recommendationBox: {
    backgroundColor: kit.c.bgSurface,
    borderRadius: radius.sm,
    padding: space[3],
    borderLeftWidth: 3,
    borderLeftColor: kit.c.accent,
    gap: space[1],
  },
  recommendationLabel: {
    ...kit.text("label"),
    color: kit.c.accentText,
  },
  recommendationText: {
    ...kit.text("body"),
    color: kit.c.textSecondary,
  },
  actionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space[2],
  },
  action: { flexGrow: 1 },
});
