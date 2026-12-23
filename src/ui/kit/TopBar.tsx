/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Barra superior de pantalla: atrás opcional, título en el papel title
 * y como mucho dos acciones (el tipo no admite una tercera).
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { IconButton, type IconButtonProps } from "./IconButton";
import { space, TOUCH, useKit } from "./theme";

export type TopBarAction = Pick<IconButtonProps, "icon" | "accessibilityLabel" | "onPress" | "testID">;

export type TopBarProps = {
  title: string;
  /** Lo que va debajo del título, solo si dice algo que cambia. Una línea; dos con la letra grande. */
  subtitle?: string;
  onBack?: () => void;
  /** Nombre accesible del botón atrás; por defecto «Atrás». */
  backLabel?: string;
  actions?: [] | [TopBarAction] | [TopBarAction, TopBarAction];
  testID?: string;
};

export function TopBar({ title, subtitle, onBack, backLabel, actions = [], testID }: TopBarProps) {
  const kit = useKit();
  const { t } = useTranslation();
  return (
    <View style={[styles.bar, { backgroundColor: kit.c.bgPage, borderBottomColor: kit.c.divider }]} testID={testID}>
      {onBack ? (
        <IconButton
          icon="back"
          accessibilityLabel={backLabel ?? t("kit.back")}
          onPress={() => {
            impact(ImpactFeedbackStyle.Light);
            onBack();
          }}
        />
      ) : (
        <View style={styles.gutter} />
      )}
      <View style={styles.title}>
        <Text accessibilityRole="header" style={[kit.text("title"), { color: kit.c.textPrimary }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        {actions.map((a) => (
          <IconButton key={a.accessibilityLabel} {...a} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space[1],
    // Con la letra grande, título y línea de debajo ocupan dos líneas cada uno.
    paddingVertical: space[1],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  gutter: { width: space[3] },
  title: { flex: 1, paddingHorizontal: space[1] },
  actions: { flexDirection: "row", minWidth: TOUCH / 4 },
});
