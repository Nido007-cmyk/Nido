/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useMemo } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Pressable } from "./Pressable";
import { useTranslation } from "react-i18next";
import { useTheme } from "../theme";
import { kitColors } from "../kit/colors";
import { spacing, radii } from "../theme/spacing";
import { useLanguage, LANGUAGES } from "../../i18n/LanguageContext";
import { fontFamilies } from "../theme/typography";
import type { Typography } from "../theme/typography";
import { scaledFont } from "../theme/scaledFont";
import { SPARE } from "../kit/theme";

interface Props {
  compact?: boolean;
}

/** Manual language picker — used in both Settings and the first-run setup wizard. */
export function LanguageSelector({ compact = false }: Props) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(typography), [typography]);
  const kc = kitColors(colors.id);
  const { t } = useTranslation();
  const { languageId, setLanguage } = useLanguage();

  return (
    <View style={styles.container}>
      {!compact && (
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text.heading }]}>
            {t("common.languageSection")}
          </Text>
        </View>
      )}
      <View style={styles.row}>
        {LANGUAGES.map((lang) => {
          const isSelected = languageId === lang.id;
          return (
            <Pressable accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              key={lang.id}
              style={[
                styles.btn,
                {
                  backgroundColor: colors.bg.cardElevated,
                  borderColor: isSelected ? colors.border.focus : colors.border.default,
                },
                isSelected && { backgroundColor: kc.accentSoft },
              ]}
              onPress={() => setLanguage(lang.id)}
            >
              <Text style={styles.flag}>{lang.icon}</Text>
              <Text
                style={[
                  typography.ui.caption, SPARE,
                  { color: isSelected ? kc.accentText : colors.text.secondary },
                  isSelected && { fontWeight: "800" },
                ]}
              >
                {lang.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const getStyles = (typography: Typography) =>
  StyleSheet.create({
  container: { gap: spacing.sm },
  sectionHeader: { gap: 2 },
  sectionTitle: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 12), fontWeight: "800", letterSpacing: 0.6 },
  row: { flexDirection: "row", gap: spacing.sm, marginTop: 4 },
  btn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  flag: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 15), ...SPARE },
});
