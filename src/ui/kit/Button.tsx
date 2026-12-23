/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Botón del kit común: primario (acento), secundario (borde), terciario
 * (solo texto) y peligro (carmesí, solo para emergencias y borrar).
 * 48 de alto; texto en el papel label. Cargando mantiene el ancho: el
 * texto se queda (invisible) y la ruedita se pone encima.
 */
import React from "react";
import { ActivityIndicator, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable } from "../components/Pressable";
import { NidoIcon, type IconName } from "../components/icons/NidoIcon";
import { radius, space, SPARE, TOUCH, useKit, type KitColors } from "./theme";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "danger";

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  accessibilityHint?: string;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function buttonColors(variant: ButtonVariant, c: KitColors): { bg: string; fg: string; border: string } {
  switch (variant) {
    case "primary":
      return { bg: c.buttonPrimaryBg, fg: c.buttonPrimaryText, border: c.buttonPrimaryBg };
    case "danger":
      return { bg: c.buttonDangerBg, fg: c.buttonDangerText, border: c.buttonDangerBg };
    case "secondary":
      return { bg: "transparent", fg: c.accentText, border: c.borderStrong };
    default:
      return { bg: "transparent", fg: c.accentText, border: "transparent" };
  }
}

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  icon,
  accessibilityHint,
  fullWidth = false,
  style,
  testID,
}: ButtonProps) {
  const kit = useKit();
  const col = buttonColors(variant, kit.c);
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      style={[
        styles.base,
        { backgroundColor: col.bg, borderColor: col.border },
        variant === "tertiary" && styles.tertiary,
        fullWidth && styles.full,
        disabled && styles.disabled,
        style,
      ]}
    >
      <View style={[styles.row, loading && styles.hidden]}>
        {icon ? <NidoIcon name={icon} size={20} color={col.fg} goldColor={col.fg} /> : null}
        <Text style={[kit.text("label"), SPARE, { color: col.fg }]} numberOfLines={2}>
          {label}
        </Text>
      </View>
      {loading ? (
        <View style={styles.overlay} pointerEvents="none">
          <ActivityIndicator color={col.fg} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TOUCH,
    paddingHorizontal: space[5],
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  tertiary: { paddingHorizontal: space[3] },
  full: { alignSelf: "stretch" },
  disabled: { opacity: 0.45 },
  row: { flexDirection: "row", alignItems: "center", gap: space[2] },
  hidden: { opacity: 0 },
  overlay: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
});
