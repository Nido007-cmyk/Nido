/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Estado vacío: con mascota o sin ella, una frase y como mucho una
 * acción.
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "./Button";
import { space, useKit, SPARE } from "./theme";

export type EmptyStateProps = {
  title: string;
  message?: string;
  /** La mascota u otra ilustración, ya con su descripción accesible. */
  art?: React.ReactNode;
  action?: { label: string; onPress: () => void };
  testID?: string;
};

export function EmptyState({ title, message, art, action, testID }: EmptyStateProps) {
  const kit = useKit();
  return (
    <View style={styles.wrap} testID={testID}>
      {art}
      <Text accessibilityRole="header" style={[kit.text("titleLg"), styles.center, { color: kit.c.textPrimary }]}>
        {title}
      </Text>
      {message ? <Text style={[kit.text("body"), styles.center, { color: kit.c.textSecondary }]}>{message}</Text> : null}
      {action ? <Button label={action.label} onPress={action.onPress} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: space[3], padding: space[8] },
  center: { textAlign: "center", maxWidth: 420, ...SPARE },
});
