/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** La entrada a «Tu mascota» en Ajustes: NIDO, como va vestido ahora. */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { NidoMascot } from "./components/calm/NidoMascot";
import { NidoIcon } from "./components/icons/NidoIcon";
import { Pressable } from "./components/Pressable";
import { radius, space, useKit } from "./kit/theme";

/** Sin `onPress` (el asistente de la primera vez) no hay adónde ir, y no sale. */
export function MascotCard({ onPress }: { onPress?: () => void }) {
  const kit = useKit();
  const { t } = useTranslation();
  if (!onPress) return null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("mascot.open")}
      accessibilityHint={t("mascot.openDesc")}
      style={[styles.card, { backgroundColor: kit.c.cardBg, borderColor: kit.c.cardBorder }]}
      testID="mascot-card"
    >
      <NidoMascot role="guide" size={76} playful={false} always />
      <View style={styles.text}>
        <Text style={[kit.text("bodyLg"), styles.title, { color: kit.c.textPrimary }]}>{t("mascot.title")}</Text>
        <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("mascot.openDesc")}</Text>
      </View>
      <NidoIcon name="chev-right" size={16} color={kit.c.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: space[3], borderRadius: radius.lg, borderWidth: 1, paddingVertical: space[3], paddingHorizontal: space[4], marginTop: space[4], marginHorizontal: space[4] },
  text: { flex: 1, gap: 2 },
  title: { fontWeight: "bold" },
});
