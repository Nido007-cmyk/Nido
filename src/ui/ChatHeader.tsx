/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import React, { useMemo } from "react";
import { View, Text, StyleSheet, useWindowDimensions } from "react-native";
import { Pressable } from "./components/Pressable";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";
import { kitColors, SPARE, TOUCH } from "./kit/theme";
import type { Colors } from "./theme/colors";
import { NidoIcon } from "./components/icons/NidoIcon";
import { NidoMascot } from "./components/calm/NidoMascot";
import type { Typography } from "./theme/typography";
import { spacing } from "./theme/spacing";
import { fontFamilies } from "./theme/typography";
import { emergencyRed, ON_EMERGENCY_RED } from "./theme/emergencyRed";
import { scaledFont } from "./theme/scaledFont";
import { roughWidth } from "./textFit";

interface Props {
  activeModelLabel?: string;
  onOpenDrawer: () => void;
  onNewChat: () => void;
  /** 0.1.46: botón de pánico (solo si el usuario lo activó). */
  panicSlot?: React.ReactNode;
  /**
   * 0.1.117 (UI nueva): botón SOS que abre la pestaña Emergencia. Navega,
   * no llama ni borra nada: no se confunde con el botón de pánico (que
   * borra datos al mantenerlo pulsado y solo aparece si se activó).
   */
  onOpenEmergency?: () => void;
}

/**
 * ChatHeader: Calm Agent top bar.
 * NIDO mascot, offline status, quick actions.
 */
/** Lo que ocupan en la fila los márgenes, el menú, NIDO, el punto, SOS y «nuevo chat», en dp. */
const TAKEN_BY_THE_ROW = 270;

export const ChatHeader = React.memo(function ChatHeader({
  activeModelLabel,
  onOpenDrawer,
  onNewChat,
  panicSlot,
  onOpenEmergency,
}: Props) {
  const { t } = useTranslation();
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  // En un teléfono estrecho «Sin conexión · privado» no cabe en una línea junto a
  // los botones: se queda en «Sin conexión». La lectura en voz alta no cambia.
  const { width, fontScale } = useWindowDimensions();
  const room = width - TAKEN_BY_THE_ROW - (panicSlot ? TOUCH + 8 : 0);
  const statusLine = t("chatHeader.statusLine");
  const status = roughWidth(statusLine, Number(typography.ui.subtext.fontSize), fontScale) <= room ? statusLine : t("chatHeader.statusShort");

  const handlePress = (callback: () => void, feedback: ImpactFeedbackStyle = ImpactFeedbackStyle.Light) => {
    impact(feedback);
    callback();
  };

  return (
    <View style={styles.headerContainer}>
      <View style={styles.topRow}>
        {/* Drawer Hamburger */}
        <Pressable accessibilityRole="button"
          style={styles.iconBtn}
          onPress={() => handlePress(onOpenDrawer)}
          hitSlop={10}
          accessibilityLabel={t("chatHeader.openDrawer")}
        >
          <NidoIcon name="menu" size={20} color={colors.text.heading} />
        </Pressable>

        {/* Brand & Mascot (rol: brand — identidad, no mensaje) */}
        <View style={styles.brandContainer}>
          <NidoMascot role="brand" size={42} />
          <View style={styles.titleColumn}>
            <View style={styles.titleRow}>
              <Text style={styles.titleText}>NIDO</Text>
            </View>
            {/* Rediseño 2026-10-10: estado en lenguaje llano. El nombre técnico
                del modelo se sigue leyendo por accesibilidad y vive en Ajustes. */}
            <View
              style={styles.statusRow}
              accessible
              accessibilityLabel={`${statusLine}. ${activeModelLabel ?? t("chatHeader.localLlmCore")}`}
            >
              <View style={styles.offlineDot} />
              <Text style={styles.statusText} numberOfLines={2}>
                {status}
              </Text>
            </View>
          </View>
        </View>

        {/* Right Action Controls */}
        <View style={styles.rightActions}>
          {onOpenEmergency && (
            <Pressable
              accessibilityRole="button"
              style={styles.sosBtn}
              onPress={() => handlePress(onOpenEmergency, ImpactFeedbackStyle.Medium)}
              hitSlop={6}
              accessibilityLabel={t("chatHeader.sosA11y")}
              testID="chat-header-sos"
            >
              <NidoIcon name="warning" size={15} color={ON_EMERGENCY_RED} />
              <Text style={styles.sosText}>{t("chatHeader.sos")}</Text>
            </Pressable>
          )}
          {panicSlot}
          {/* New Chat Button */}
          <Pressable accessibilityRole="button"
            style={styles.newChatBtn}
            onPress={() => handlePress(onNewChat, ImpactFeedbackStyle.Medium)}
            hitSlop={6}
            accessibilityLabel={t("chatHeader.newChatSession")}
          >
            <NidoIcon name="add" size={20} color={kitColors(colors.id).accentText} />
          </Pressable>
        </View>
      </View>
    </View>
  );
});

// UI común (fase 2, chat): acentos del kit y botones de la barra con la
// zona táctil mínima del móvil (antes 38 px más hitSlop).
const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
  sosBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    // Auditoría 2026-12-15 (MA11): alto mínimo, no fijo: con la letra
    // grande la palabra SOS ya no se recorta.
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 19,
    backgroundColor: emergencyRed(colors),
  },
  sosText: {
    ...typography.ui.titleSm,
    color: ON_EMERGENCY_RED,
    fontWeight: "700",
    letterSpacing: 0.4,
    ...SPARE,
  },
  headerContainer: {
    backgroundColor: colors.bg.black,
    borderBottomWidth: 0,
    borderBottomColor: "transparent",
    paddingHorizontal: spacing.md,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 6,
  },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 1 },
  // Auditoría de UI 2026-12-15: sin encoger, «Sin conexión · privado» se
  // salía de su columna y se metía bajo los botones de la derecha.
  statusText: { ...typography.ui.subtext, color: colors.text.secondary, flexShrink: 1, ...SPARE },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  iconBtn: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  brandContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  titleColumn: {
    flex: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  titleText: {
    ...typography.ui.title,
    color: colors.text.heading,
    letterSpacing: 0.5,
    ...SPARE,
  },
  offlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: k.accent,
  },
  rightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  newChatBtn: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: 12,
    backgroundColor: k.accentSoft,
    borderColor: "transparent",
    borderWidth: 0,
    alignItems: "center",
    justifyContent: "center",
  },
});
};
