/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ProgressBar (determinada o no), Spinner y Skeleton. Los tres llevan un
 * texto que dice qué se espera: sin él, TalkBack no tiene nada que
 * decir. Con «Quitar animaciones» la barra indeterminada y el esqueleto
 * se quedan quietos.
 */
import React, { useEffect, useRef } from "react";
import { ActivityIndicator, Animated, Easing, StyleSheet, Text, View, type DimensionValue } from "react-native";
import { radius, space, useKit, SPARE } from "./theme";
import { useReducedMotion } from "./useReducedMotion";

/** Fracción segura entre 0 y 1. */
export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export type ProgressBarProps = {
  label: string;
  /** 0 a 1; sin valor la barra es indeterminada. */
  value?: number;
  testID?: string;
};

export function ProgressBar({ label, value, testID }: ProgressBarProps) {
  const kit = useKit();
  const reduced = useReducedMotion();
  const slide = useRef(new Animated.Value(0)).current;
  const indeterminate = value === undefined;

  useEffect(() => {
    if (!indeterminate || reduced) return;
    const loop = Animated.loop(Animated.timing(slide, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [indeterminate, reduced, slide]);

  const pct = Math.round(clampProgress(value ?? 0) * 100);
  const fillWidth: DimensionValue = indeterminate ? "35%" : `${pct}%`;
  const left = indeterminate && !reduced ? slide.interpolate({ inputRange: [0, 1], outputRange: ["-35%", "100%"] }) : 0;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={indeterminate ? undefined : { min: 0, max: 100, now: pct }}
      style={styles.wrap}
    >
      <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{indeterminate ? label : `${label} · ${pct} %`}</Text>
      <View style={[styles.track, { backgroundColor: kit.c.bgSunken }]}>
        <Animated.View style={[styles.fill, { width: fillWidth, left, backgroundColor: kit.c.accent }]} />
      </View>
    </View>
  );
}

export function Spinner({ label, testID }: { label: string; testID?: string }) {
  const kit = useKit();
  return (
    <View testID={testID} accessible accessibilityRole="progressbar" accessibilityLabel={label} style={styles.spinner}>
      <ActivityIndicator color={kit.c.accent} />
      <Text style={[kit.text("body"), SPARE, { color: kit.c.textSecondary }]}>{label}</Text>
    </View>
  );
}

export function Skeleton({ label, lines = 3, testID }: { label: string; lines?: number; testID?: string }) {
  const kit = useKit();
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, pulse]);
  return (
    <View testID={testID} accessible accessibilityRole="progressbar" accessibilityLabel={label} style={styles.skeleton}>
      {Array.from({ length: Math.max(1, lines) }, (_, i) => (
        <Animated.View
          key={i}
          style={[styles.bone, { opacity: pulse, backgroundColor: kit.c.bgSunken, width: i === lines - 1 && lines > 1 ? "60%" : "100%" }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[1] },
  track: { height: 6, borderRadius: radius.pill, overflow: "hidden" },
  fill: { position: "absolute", top: 0, bottom: 0, borderRadius: radius.pill },
  spinner: { flexDirection: "row", alignItems: "center", gap: space[3], minHeight: 48 },
  skeleton: { gap: space[2] },
  bone: { height: 14, borderRadius: radius.sm / 2 },
});
