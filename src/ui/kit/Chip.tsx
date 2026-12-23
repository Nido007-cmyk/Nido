/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Chip (filtro o etiqueta que se puede tocar) y StatusPill (estado que
 * solo se lee: privacidad, estado de una tarea). Los dos llevan icono y
 * texto, nunca solo color.
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Pressable } from "../components/Pressable";
import { NidoIcon, type IconName } from "../components/icons/NidoIcon";
import { radius, space, SPARE, TOUCH, useKit, type KitColors } from "./theme";

export type ChipProps = {
  label: string;
  icon: IconName;
  selected?: boolean;
  onPress: () => void;
  testID?: string;
};

export function Chip({ label, icon, selected = false, onPress, testID }: ChipProps) {
  const kit = useKit();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={{ top: (TOUCH - 36) / 2, bottom: (TOUCH - 36) / 2 }}
      testID={testID}
      style={[
        styles.chip,
        { borderColor: selected ? kit.c.accent : kit.c.borderStrong, backgroundColor: selected ? kit.c.accentSoft : kit.c.bgSurface },
      ]}
    >
      <NidoIcon name={selected ? "check" : icon} size={16} color={selected ? kit.c.accentText : undefined} goldColor={selected ? kit.c.accentText : undefined} />
      <Text style={[kit.text("label"), SPARE, { color: selected ? kit.c.accentText : kit.c.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

export type PillTone = "neutral" | "ok" | "warning" | "danger";

export function pillColors(tone: PillTone, c: KitColors): { fg: string; border: string; bg: string } {
  switch (tone) {
    case "ok":
      return { fg: c.accentText, border: c.accent, bg: c.accentSoft };
    case "warning":
      return { fg: c.warningText, border: c.warningIcon, bg: c.warningSoft };
    case "danger":
      return { fg: c.dangerText, border: c.danger, bg: c.dangerSoft };
    default:
      return { fg: c.textSecondary, border: c.borderDefault, bg: c.bgRaised };
  }
}

const PILL_ICON: Record<PillTone, IconName> = { neutral: "info", ok: "success", warning: "warning", danger: "error" };

export function StatusPill({ label, tone = "neutral", icon, testID }: { label: string; tone?: PillTone; icon?: IconName; testID?: string }) {
  const kit = useKit();
  const col = pillColors(tone, kit.c);
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={label} testID={testID} style={[styles.pill, { borderColor: col.border, backgroundColor: col.bg }]}>
      <NidoIcon name={icon ?? PILL_ICON[tone]} size={14} color={col.fg} goldColor={col.fg} />
      <Text style={[kit.text("caption"), SPARE, { color: col.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: space[1], paddingHorizontal: space[3], borderRadius: radius.pill, borderWidth: 1, overflow: "hidden" },
  pill: { flexDirection: "row", alignItems: "center", gap: space[1], paddingHorizontal: space[2], paddingVertical: 2, borderRadius: radius.pill, borderWidth: 1, alignSelf: "flex-start" },
});
