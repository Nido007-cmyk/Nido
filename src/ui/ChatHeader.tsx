/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import React, { useMemo } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Pressable } from "./components/Pressable";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";
import { kitColors, TOUCH } from "./kit/theme";
import type { Colors } from "./theme/colors";
import { NidoIcon, type IconName } from "./components/icons/NidoIcon";
import { NidoMascot } from "./components/calm/NidoMascot";
import type { Typography } from "./theme/typography";
import { spacing, radii } from "./theme/spacing";
import { fontFamilies } from "./theme/typography";
import { emergencyRed, ON_EMERGENCY_RED } from "./theme/emergencyRed";

interface Props {
  toneIcon: IconName;
  deepResearchActive: boolean;
  activeModelLabel?: string;
  onOpenDrawer: () => void;
  /** 0.1.55: el tono pasó al chip junto al cuadro de texto; aquí es opcional. */
  onCycleTone?: () => void;
  onNewChat: () => void;
  onToggleDeepResearch?: () => void;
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
 * NIDO mascot, offline status, deep research indicator, quick actions.
 */
export function ChatHeader({
  toneIcon,
  deepResearchActive,
  activeModelLabel,
  onOpenDrawer,
  onCycleTone,
  onNewChat,
  onToggleDeepResearch,
  panicSlot,
  onOpenEmergency,
}: Props) {
  const { t } = useTranslation();
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);

  const handlePress = (callback: () => void, feedback: ImpactFeedbackStyle = ImpactFeedbackStyle.Light) => {
    impact(feedback);
    callback();
  };

  return (
    <View
      style={[
        styles.headerContainer,
        deepResearchActive && styles.headerContainerDeepResearch,
      ]}
    >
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
          <NidoMascot role="brand" size={34} />
          <View style={styles.titleColumn}>
            <View style={styles.titleRow}>
              <Text style={styles.titleText}>NIDO</Text>
            </View>
            {/* Rediseño 2026-10-10: estado en lenguaje llano. El nombre técnico
                del modelo se sigue leyendo por accesibilidad y vive en Ajustes. */}
            <View
              style={styles.statusRow}
              accessible
              accessibilityLabel={`${t("chatHeader.statusLine")}. ${activeModelLabel ?? t("chatHeader.localLlmCore")}`}
            >
              <View style={styles.offlineDot} />
              <Text style={styles.statusText} numberOfLines={2}>
                {t("chatHeader.statusLine")}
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
          {/* Tone Selector Pill (only when the screen still wants it here) */}
          {onCycleTone && (
            <Pressable accessibilityRole="button"
              style={styles.tonePill}
              onPress={() => handlePress(onCycleTone)}
              // Auditoría 0.1.146 (caza de D-01, hallada por la guarda):
              // 32 + 6 + 6 = 44; con 8 por lado llega a 48.
              hitSlop={8}
              accessibilityLabel={t("chatHeader.cycleTone")}
            >
              <NidoIcon name={toneIcon} size={16} color={kitColors(colors.id).accentText} />
            </Pressable>
          )}

          {/* New Chat Button */}
          <Pressable accessibilityRole="button"
            style={styles.newChatBtn}
            onPress={() => handlePress(onNewChat, ImpactFeedbackStyle.Medium)}
            hitSlop={6}
            accessibilityLabel={t("chatHeader.newChatSession")}
          >
            <NidoIcon name="new-chat" size={18} color={kitColors(colors.id).accentText} />
          </Pressable>
        </View>
      </View>

      {/* Sub-bar: Telemetry & Deep Research Indicator / Toggle */}
      <View style={styles.subBar}>
        {onToggleDeepResearch ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t("chatHeader.deepResearch")}
            style={[
              styles.deepResearchPill,
              deepResearchActive && styles.deepResearchPillActive,
            ]}
            onPress={() => handlePress(onToggleDeepResearch, ImpactFeedbackStyle.Medium)}
            hitSlop={6}
          >
            <NidoIcon name="deep-research" size={14} />
            <Text
              style={[
                styles.deepResearchText,
                deepResearchActive && styles.deepResearchTextActive,
              ]}
            >
              {t("chatHeader.deepResearch")}
            </Text>
            <View
              style={[
                styles.deepResearchStatusIndicator,
                deepResearchActive && styles.deepResearchStatusIndicatorActive,
              ]}
            />
          </Pressable>
        ) : deepResearchActive ? (
          <View style={[styles.deepResearchPill, styles.deepResearchPillActive]}>
            <NidoIcon name="deep-research" size={14} />
            <Text style={[styles.deepResearchText, styles.deepResearchTextActive]}>
              {t("chatHeader.deepResearchActive")}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

// UI común (fase 2, chat): acentos del kit y botones de la barra con la
// zona táctil mínima del móvil (antes 38 px más hitSlop).
const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
  sosBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 19,
    backgroundColor: emergencyRed(colors),
  },
  sosText: {
    ...typography.ui.titleSm,
    color: ON_EMERGENCY_RED,
    fontWeight: "700",
    letterSpacing: 0.4,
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
  statusText: { ...typography.ui.subtext, color: colors.text.secondary, flexShrink: 1 },
  headerContainerDeepResearch: {
    backgroundColor: k.accentSoft,
    borderBottomColor: k.accent,
  },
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
  hamburgerIcon: {
    color: colors.text.heading,
    fontFamily: fontFamilies.sans,
    fontSize: 18,
    fontWeight: "700",
  },
  brandContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    marginLeft: 8,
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
  },
  offlineStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: k.accentSoft,
    borderColor: k.accent,
    borderWidth: 1,
    borderRadius: radii.xs,
    paddingHorizontal: 5,
    paddingVertical: 1,
    gap: 3,
  },
  offlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: k.accent,
  },
  modelPillText: {
    ...typography.mono.xs,
    color: colors.text.dim,
    marginTop: 1,
  },
  rightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  tonePill: {
    backgroundColor: colors.bg.card,
    borderColor: colors.border.default,
    borderWidth: 1,
    borderRadius: 16,
    height: 32,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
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
  newChatIcon: {
    color: k.accentText,
    fontFamily: fontFamilies.sans,
    fontSize: 18,
    fontWeight: "700",
    marginTop: -1,
  },
  subBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  deepResearchPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.bg.subtle,
    borderColor: colors.border.subtle,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 5,
  },
  deepResearchPillActive: {
    backgroundColor: k.accentSoft,
    borderColor: k.accent,
  },
  deepResearchIcon: {
    fontFamily: fontFamilies.sans,
    fontSize: 12,
  },
  // Auditoría UI (2026-12-15): texto junto a un icono en fila; sin encogerse, al envolver se salía por la derecha.
  deepResearchText: {
    flexShrink: 1,
    ...typography.mono.xs,
    color: colors.text.muted,
    fontWeight: "600",
  },
  deepResearchTextActive: {
    color: k.accentText,
    fontWeight: "700",
  },
  deepResearchStatusIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.text.dim,
  },
  deepResearchStatusIndicatorActive: {
    backgroundColor: k.accent,
  },
  telemetryBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: k.accentSoft,
    borderColor: k.accent,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 5,
    marginLeft: "auto",
  },
  telemetryText: {
    ...typography.mono.xs,
    color: kitColors(colors.id).accentText,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  telemetryUnit: {
    color: colors.text.muted,
    fontWeight: "500",
  },
});
};
