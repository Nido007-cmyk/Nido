/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Text, StyleSheet } from "react-native";
import { useTheme } from "./theme/ThemeContext";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import { fontFamilies } from "./theme/typography";
import { NidoIcon, type IconName } from "./components/icons/NidoIcon";
import type { Typography } from "./theme/typography";
import { scaledFont } from "./theme/scaledFont";
import { SPARE } from "./kit/theme";

/**
 * Simple auto-dismissing toast. Renders nothing when `message` is null.
 * `icon` sits beside the text (never as an emoji inside the string).
 */
export function Toast({ message, icon, onHide }: { message: string | null; icon?: IconName; onHide: () => void }) {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = getStyles(colors, typography);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return;
    // Auditoría 2026-12-15 (MA2): el aviso se oye con el lector de
    // pantalla (antes solo se veía) y dura lo mismo que el del kit.
    AccessibilityInfo.announceForAccessibility(message);
    Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(onHide);
    }, 2400);
    return () => clearTimeout(timer);
  }, [message, opacity, onHide]);

  if (!message) return null;

  return (
    <Animated.View style={[styles.container, { opacity }]} pointerEvents="none" accessibilityLiveRegion="polite">
      {icon ? <NidoIcon name={icon} size={16} color={kc.buttonPrimaryText} goldColor={kc.buttonPrimaryText} /> : null}
      <Text style={styles.text}>{message}</Text>
    </Animated.View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    container: {
      position: "absolute",
      // Just below the screen headers (the chat header is the taller one).
      top: 96,
      alignSelf: "center",
      zIndex: 10,
      elevation: 10,
      // Inverted pill: dark in daylight, light in night garden.
      backgroundColor: colors.text.primary,
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: colors.border.subtle,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      maxWidth: "90%",
    },
    text: { color: k.buttonPrimaryText, fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 13), fontWeight: "600", flexShrink: 1, ...SPARE },
  });
};
