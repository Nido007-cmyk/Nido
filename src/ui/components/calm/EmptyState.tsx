/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * EmptyState — Calm Agent designed empty state.
 *
 * Spec §17: Every important surface needs a designed empty state.
 * Not just "No data". Explain what will appear and the next step.
 */

import React, { useMemo } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { useTheme } from "../../theme";
import { kitColors } from "../../kit/colors";
import type { Colors } from "../../theme/colors";
import type { Typography } from "../../theme/typography";
import { spacing, radii } from "../../theme/spacing";
import { NidoMascot, type MascotRole } from "./NidoMascot";
import { useMascotHidden } from "../../mascot/lookStore";

interface Props {
  /** Main heading, e.g. "Nothing here yet" */
  title: string;
  /** Explanation of what will appear here */
  description: string;
  /** Optional next step action */
  actionLabel?: string;
  onAction?: () => void;
  /** Show mascot (default true for warmth) */
  showMascot?: boolean;
  /**
   * Rol de la mascota en este empty state. Por defecto "guide" (orientación).
   * Usa "connection" para momentos NIDO↔NIDO y "recovery" para errores.
   */
  mascotRole?: MascotRole;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  showMascot = true,
  mascotRole = "guide",
}: Props) {
  const { colors, typography } = useTheme();
  const mascotHidden = useMascotHidden();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);

  return (
    <View style={styles.container}>
      {showMascot && !mascotHidden && (
        <View style={styles.mascotWrap}>
          <NidoMascot role={mascotRole} />
        </View>
      )}
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>
      {actionLabel && onAction && (
        <TouchableOpacity
          style={styles.actionButton}
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text style={styles.actionText}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    container: {
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.xl,
      paddingVertical: spacing.xl * 1.5,
    },
    mascotWrap: {
      marginBottom: spacing.md,
      opacity: 0.95,
    },
    title: {
      ...typography.ui.body,
      fontWeight: "600",
      color: colors.text.primary,
      // A lo ancho: ajustado a su texto, a 1,5 px por punto se partía en dos.
      alignSelf: "stretch",
      textAlign: "center",
      marginBottom: spacing.sm,
    },
    description: {
      ...typography.ui.subtext,
      color: colors.text.secondary,
      textAlign: "center",
      marginBottom: spacing.lg,
    },
    actionButton: {
      backgroundColor: colors.bg.subtle,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: 9999,
      minHeight: 48,
      justifyContent: "center",
    },
    actionText: {
      ...typography.ui.body,
      color: colors.text.primary,
      fontWeight: "500",
    },
  });
};
