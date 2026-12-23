/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useContext, useMemo, useState } from "react";
import { View, Text, StyleSheet, LayoutAnimation, Platform, UIManager } from "react-native";
import { Pressable } from "./components/Pressable";
import { impact } from "../services/haptics";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { spacing, radii } from "./theme/spacing";
import { NidoIcon, isIconName, type IconName } from "./components/icons/NidoIcon";
import { fontFamilies } from "./theme/typography";
import { scaledFont } from "./theme/scaledFont";
import { InSettingsGroup } from "./SettingsGroup";
import { SPARE } from "./kit/theme";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

interface Props {
  /**
   * Frozen icon name (preferred) or a legacy glyph. Since the owner's
   * 2026-12-12 decision no caller passes a glyph; the string fallback stays
   * only so an old caller cannot crash the section.
   */
  icon: IconName | string;
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

/** Collapsible section for the Settings screen — styled with field terminal elevation */
export function AccordionSection({ icon, title, defaultOpen = false, children }: Props) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);

  const [open, setOpen] = useState(defaultOpen);
  const grouped = useContext(InSettingsGroup);

  const toggle = () => {
    impact();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((o) => !o);
  };

  return (
    <View style={grouped ? null : styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        style={styles.header}
        onPress={toggle}
      >
        <View style={styles.iconBox}>
          {isIconName(icon) ? (
            <NidoIcon name={icon} size={20} />
          ) : (
            <Text style={styles.headerIcon}>{icon}</Text>
          )}
        </View>
        <Text style={styles.headerTitle}>{title}</Text>
        <NidoIcon name={open ? "chev-up" : "chev-down"} size={14} color={colors.text.dim} />
      </Pressable>
      {open && <View style={styles.body}>{children}</View>}
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
  container: {
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    borderRadius: 16,
    backgroundColor: colors.bg.card,
    borderWidth: 1,
    borderColor: colors.border.default,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 56,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: k.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  headerIcon: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 16), ...SPARE },
  headerTitle: {
    ...typography.ui.body,
    color: colors.text.primary,
    fontWeight: "600",
    flex: 1,
  },
  body: {
    paddingBottom: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border.subtle,
  },
});
};
