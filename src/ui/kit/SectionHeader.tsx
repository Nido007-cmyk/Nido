/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Titular de sección: papel label en texto secundario, sin mayúsculas
 * forzadas, con el filete dorado corto delante (el acento premium de la
 * casa, solo adorno: el lector de pantalla lee el titular).
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { radius, space, useKit, SPARE } from "./theme";

export function SectionHeader({ title, testID }: { title: string; testID?: string }) {
  const kit = useKit();
  return (
    <View style={styles.row}>
      <View style={[styles.rule, { backgroundColor: kit.c.accentGold }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden />
      <Text accessibilityRole="header" testID={testID} style={[kit.text("label"), SPARE, { color: kit.c.textSecondary }]}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space[2], marginTop: space[6], marginBottom: space[2] },
  rule: { width: 16, height: 2, borderRadius: radius.pill },
});
