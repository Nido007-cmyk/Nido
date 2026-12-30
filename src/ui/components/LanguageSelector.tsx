/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useMemo, useState } from "react";
import { View, Text, StyleSheet, useWindowDimensions } from "react-native";
import { Pressable } from "./Pressable";
import { useTranslation } from "react-i18next";
import { useTheme } from "../theme";
import { kitColors } from "../kit/colors";
import { spacing, radii } from "../theme/spacing";
import { useLanguage, LANGUAGES } from "../../i18n/LanguageContext";
import { fontFamilies } from "../theme/typography";
import type { Typography } from "../theme/typography";
import { scaledFont } from "../theme/scaledFont";
import { languagesFit } from "../setupFit";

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
  // Con la letra grande, «Español» y «Português» salían cortados en su tercio: uno por fila.
  const { width, fontScale } = useWindowDimensions();
  const [rowWidth, setRowWidth] = useState<number | null>(null);
  const beside = languagesFit({
    // Hasta que se mide: la pantalla menos los márgenes del asistente y de la tarjeta.
    width: rowWidth ?? width - 82,
    gap: spacing.sm,
    flagSize: Number(styles.flag.fontSize),
    fontSize: Number(typography.ui.caption.fontSize),
    fontScale,
    labels: LANGUAGES.map((l) => l.label),
  });

  return (
    <View style={styles.container}>
      {!compact && (
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text.heading }]}>
            {t("common.languageSection")}
          </Text>
        </View>
      )}
      <View style={[styles.row, !beside && styles.column]} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
        {LANGUAGES.map((lang) => {
          const isSelected = languageId === lang.id;
          return (
            <Pressable accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              key={lang.id}
              style={[
                styles.btn,
                beside && styles.btnBeside,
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
                  typography.ui.caption,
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
  column: { flexDirection: "column" },
  btnBeside: { flex: 1 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  flag: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 15) },
});
