/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Botón de solo icono. El nombre accesible es obligatorio (TalkBack no
 * tiene otra cosa que leer) y la zona táctil es de 48 aunque el icono
 * mida 24.
 */
import React from "react";
import { StyleSheet } from "react-native";
import { Pressable } from "../components/Pressable";
import { NidoIcon, type IconName } from "../components/icons/NidoIcon";
import { radius, TOUCH, useKit } from "./theme";

export type IconButtonProps = {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
  /** «onAccent» va sobre una superficie del color de acento. */
  variant?: "normal" | "onAccent";
  disabled?: boolean;
  selected?: boolean;
  accessibilityHint?: string;
  testID?: string;
};

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = "normal",
  disabled = false,
  selected,
  accessibilityHint,
  testID,
}: IconButtonProps) {
  const { c } = useKit();
  const tint = variant === "onAccent" ? c.textOnAccent : undefined;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      testID={testID}
      style={[styles.base, selected && { backgroundColor: c.accentSoft }, disabled && styles.disabled]}
    >
      <NidoIcon name={icon} size={24} color={tint} goldColor={tint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  disabled: { opacity: 0.45 },
});
