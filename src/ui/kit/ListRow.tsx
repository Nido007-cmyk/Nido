/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Fila de lista: 56 de alto como mínimo, con icono, con valor, con
 * interruptor o con flecha (si se puede tocar). Separador en
 * border.subtle. Con interruptor, toda la fila lo cambia y TalkBack lee
 * la fila entera como un interruptor.
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Pressable } from "../components/Pressable";
import { NidoIcon, type IconName } from "../components/icons/NidoIcon";
import { Switch, type SwitchProps } from "./Switch";
import { space, useKit } from "./theme";

export type ListRowProps = {
  title: string;
  subtitle?: string;
  icon?: IconName;
  value?: string;
  toggle?: { value: boolean; onValueChange: (v: boolean) => void; tone?: SwitchProps["tone"] };
  onPress?: () => void;
  divider?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
};

export function ListRow({ title, subtitle, icon, value, toggle, onPress, divider = true, disabled = false, accessibilityHint, testID }: ListRowProps) {
  const kit = useKit();
  const content = (
    <>
      {icon ? <NidoIcon name={icon} size={24} /> : null}
      <View style={styles.texts}>
        <Text style={[kit.text("body"), { color: kit.c.textPrimary }]}>{title}</Text>
        {subtitle ? <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{subtitle}</Text> : null}
      </View>
      {value ? <Text style={[kit.text("body"), styles.value, { color: kit.c.textSecondary }]}>{value}</Text> : null}
      {toggle ? (
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Switch value={toggle.value} onValueChange={toggle.onValueChange} accessibilityLabel={title} disabled={disabled} tone={toggle.tone} />
        </View>
      ) : null}
      {onPress && !toggle ? <NidoIcon name="chev-right" size={20} color={kit.c.textTertiary} goldColor={kit.c.textTertiary} /> : null}
    </>
  );
  const rowStyle = [styles.row, divider && { borderBottomColor: kit.c.divider, borderBottomWidth: StyleSheet.hairlineWidth }, disabled && styles.disabled];
  if (toggle) {
    return (
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ checked: toggle.value, disabled }}
        disabled={disabled}
        onPress={() => toggle.onValueChange(!toggle.value)}
        testID={testID}
        style={rowStyle}
      >
        {content}
      </Pressable>
    );
  }
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, subtitle, value].filter(Boolean).join(". ")}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        testID={testID}
        style={rowStyle}
      >
        {content}
      </Pressable>
    );
  }
  return (
    <View style={rowStyle} testID={testID} accessible accessibilityLabel={[title, subtitle, value].filter(Boolean).join(". ")}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[2], paddingHorizontal: space[4] },
  texts: { flex: 1, gap: 2 },
  value: { maxWidth: "40%", textAlign: "right" },
  disabled: { opacity: 0.45 },
});
