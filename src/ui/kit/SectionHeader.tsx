/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Titular de sección: papel label en texto secundario, sin mayúsculas forzadas. */
import React from "react";
import { StyleSheet, Text } from "react-native";
import { space, useKit } from "./theme";

export function SectionHeader({ title, testID }: { title: string; testID?: string }) {
  const kit = useKit();
  return (
    <Text accessibilityRole="header" testID={testID} style={[kit.text("label"), styles.h, { color: kit.c.textSecondary }]}>
      {title}
    </Text>
  );
}

const styles = StyleSheet.create({
  h: { marginTop: space[6], marginBottom: space[2] },
});
