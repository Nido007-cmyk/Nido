/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Interruptor. Se dibuja aquí y no con el de Android, cuya bola sobresale de
 * una barra más fina. La bola se desliza; con «reducir movimiento» salta. El
 * estado no va solo en el color: la bola encendida lleva la marca.
 */
import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { Pressable } from "../components/Pressable";
import { NidoIcon } from "../components/icons/NidoIcon";
import { radius, useKit } from "./theme";
import { motionMs, useReducedMotion } from "./useReducedMotion";

export type SwitchProps = {
  value: boolean;
  onValueChange: (v: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
  /** El color encendido: «danger» para lo que borra, «warning» para lo que protege menos. */
  tone?: "accent" | "danger" | "warning";
  testID?: string;
};

const TRAVEL = 20;

export function Switch({ value, onValueChange, accessibilityLabel, disabled = false, tone = "accent", testID }: SwitchProps) {
  const { c } = useKit();
  const reduced = useReducedMotion();
  const at = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(at, { toValue: value ? 1 : 0, duration: reduced ? 0 : motionMs("fast", false), useNativeDriver: true }).start();
  }, [at, reduced, value]);
  const on = tone === "danger" ? c.danger : tone === "warning" ? c.warningIcon : c.accent;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => {
        impact(ImpactFeedbackStyle.Light);
        onValueChange(!value);
      }}
      hitSlop={8}
      testID={testID}
      style={[styles.track, { backgroundColor: c.borderStrong }, disabled && styles.disabled]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.fill, { backgroundColor: on, opacity: at }]} />
      <Animated.View
        style={[
          styles.thumb,
          { backgroundColor: c.bgSurface, transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [0, TRAVEL] }) }] },
        ]}
      >
        <View style={!value && styles.hidden}>
          <NidoIcon name="check" size={14} color={on} />
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: 52, height: 32, borderRadius: radius.pill, padding: 4, justifyContent: "center" },
  fill: { borderRadius: radius.pill },
  thumb: { width: 24, height: 24, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  hidden: { opacity: 0 },
  disabled: { opacity: 0.45 },
});
