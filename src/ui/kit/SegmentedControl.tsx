/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Control segmentado de 2 a 4 opciones, 48 de alto. La elegida se ve por
 * algo más que el color: va en superficie con borde y en negrita, y
 * TalkBack la anuncia como seleccionada.
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Pressable } from "../components/Pressable";
import { fontFace, radius, space, TOUCH, useKit, SPARE } from "./theme";

export type SegmentOption<T extends string> = { value: T; label: string; testID?: string };

export type SegmentedControlProps<T extends string> = {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
  testID?: string;
};

export function SegmentedControl<T extends string>({ options, value, onChange, accessibilityLabel, testID }: SegmentedControlProps<T>) {
  const kit = useKit();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[styles.track, { backgroundColor: kit.c.bgSunken, borderColor: kit.c.borderDefault }]}
    >
      {options.slice(0, 4).map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            // Auditoría 0.1.146 (caza de D-01): el segmento mide TOUCH - 4
            // dentro de una pista con 2 de relleno; el toque alcanza 48.
            hitSlop={{ top: 2, bottom: 2 }}
            testID={o.testID}
            style={[
              styles.segment,
              selected && [{ backgroundColor: kit.c.bgSurface, borderColor: kit.c.borderElevated }, kit.shadow("raised")],
            ]}
          >
            <Text
              // Una palabra sola se encoge antes que partirse («Documento / s», con la letra grande).
              numberOfLines={/\s/.test(o.label.trim()) ? 2 : 1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={[kit.text("body"), selected && fontFace("sans", 700), styles.text, { color: selected ? kit.c.textPrimary : kit.c.textSecondary }]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", borderRadius: radius.pill, borderWidth: 1, padding: 2, gap: 2 },
  segment: {
    flex: 1,
    minHeight: TOUCH - 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space[2],
    overflow: "hidden",
  },
  text: { textAlign: "center", ...SPARE },
});
