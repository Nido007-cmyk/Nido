/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Aviso breve que se va solo: información, éxito o error, con icono y
 * texto. Se anuncia al lector de pantalla al aparecer (TalkBack no lee
 * lo que no tiene foco). Funde; con «Quitar animaciones» funde en
 * motion.reduced.
 */
import React, { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, StyleSheet, Text } from "react-native";
import { NidoIcon, type IconName } from "../components/icons/NidoIcon";
import { radius, space, useKit, SPARE } from "./theme";
import { motionMs, useReducedMotion } from "./useReducedMotion";

export type ToastTone = "info" | "success" | "error";
const ICON: Record<ToastTone, IconName> = { info: "info", success: "success", error: "error" };
/** Tiempo a la vista antes de irse; un error se queda más. */
export function toastVisibleMs(tone: ToastTone): number {
  return tone === "error" ? 4000 : 2400;
}

export type ToastProps = { message: string | null; tone?: ToastTone; onHide: () => void; testID?: string };

export function Toast({ message, tone = "info", onHide, testID }: ToastProps) {
  const kit = useKit();
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return;
    AccessibilityInfo.announceForAccessibility(message);
    Animated.timing(opacity, { toValue: 1, duration: motionMs("fast", reduced), useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: motionMs("base", reduced), useNativeDriver: true }).start(() => onHide());
    }, toastVisibleMs(tone));
    return () => clearTimeout(timer);
  }, [message, tone, reduced, opacity, onHide]);

  if (!message) return null;
  // Píldora invertida: tinta sobre papel en claro, papel sobre tinta en oscuro.
  const bg = kit.c.textPrimary;
  const fg = kit.c.bgPage;
  return (
    <Animated.View testID={testID} pointerEvents="none" style={[styles.toast, { opacity, backgroundColor: bg }, kit.shadow("overlay")]}>
      <NidoIcon name={ICON[tone]} size={18} color={fg} goldColor={fg} />
      <Text style={[kit.text("label"), styles.text, { color: fg }]}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    bottom: space[12] * 2,
    alignSelf: "center",
    maxWidth: "90%",
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderRadius: radius.pill,
    zIndex: 10,
    elevation: 10,
  },
  text: { flexShrink: 1, ...SPARE },
});
