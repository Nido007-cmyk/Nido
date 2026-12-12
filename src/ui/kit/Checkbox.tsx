/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Casilla de verdad, en lugar de las ☐ ☑ escritas como texto: 48 de zona,
 * caja de 22 con borde fuerte, marca de check (no solo color) y TalkBack
 * la anuncia como casilla marcada o no.
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Pressable } from "../components/Pressable";
import { NidoIcon } from "../components/icons/NidoIcon";
import { radius, space, TOUCH, useKit } from "./theme";

export type CheckboxProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  testID?: string;
};

export function Checkbox({ checked, onChange, label, disabled = false, testID }: CheckboxProps) {
  const kit = useKit();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      testID={testID}
      style={[styles.row, disabled && styles.disabled]}
    >
      <View
        style={[
          styles.box,
          { borderColor: checked ? kit.c.accent : kit.c.fieldBorder, backgroundColor: checked ? kit.c.accent : kit.c.fieldBg },
        ]}
      >
        {checked ? <NidoIcon name="check" size={16} color={kit.c.textOnAccent} goldColor={kit.c.textOnAccent} /> : null}
      </View>
      <Text style={[kit.text("body"), styles.label, { color: kit.c.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: TOUCH, flexDirection: "row", alignItems: "center", gap: space[3] },
  box: { width: 22, height: 22, borderRadius: radius.sm / 2, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  label: { flex: 1 },
  disabled: { opacity: 0.45 },
});
