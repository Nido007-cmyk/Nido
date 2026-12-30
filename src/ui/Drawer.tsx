/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, Animated, ScrollView, Image, useWindowDimensions } from "react-native";
import { Pressable } from "./components/Pressable";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { useTranslation } from "react-i18next";
import { ChatSession } from "../services/chatHistory";
import { DrawerFooterStats } from "./DrawerFooterStats";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { NidoIcon, type IconName } from "./components/icons/NidoIcon";
import { spacing, radii } from "./theme/spacing";
import { PrivateTextInput } from "./components/PrivateTextInput";
import { filterByTitle } from "./navigation/search";
import { drawerWidthFor, visibleSessions } from "./drawerLayout";
import { fontFamilies } from "./theme/typography";
import { scaledFont } from "./theme/scaledFont";

export interface DrawerItem {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  items: DrawerItem[];
  sessions?: ChatSession[];
  activeSessionId?: string | null;
  onNewChat?: () => void;
  onSelectSession?: (id: string) => void;
  onDeleteSession?: (id: string) => void;
}

function formatTimestamp(ms: number, t: { (key: string): string; (key: string, opts: Record<string, unknown>): string }): string {
  const diffMin = (Date.now() - ms) / 60000;
  if (diffMin < 1) return t("time.justNow");
  if (diffMin < 60) return t("time.minutesAgo", { count: Math.floor(diffMin) });
  const diffHr = diffMin / 60;
  if (diffHr < 24) return t("time.hoursAgo", { count: Math.floor(diffHr) });
  return t("time.daysAgo", { count: Math.floor(diffHr / 24) });
}

/**
 * Vive montado aunque esté cerrado, para abrirse al momento. Con las mismas
 * props no se repinta: el chat se pinta diez veces por segundo mientras
 * contesta, y el menú iba detrás con todas sus conversaciones.
 */
export const Drawer = React.memo(function Drawer({
  open,
  onClose,
  items,
  sessions,
  activeSessionId,
  onNewChat,
  onSelectSession,
  onDeleteSession,
}: Props) {
  const { t } = useTranslation();
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);

  // 0.1.55: buscar en el historial (sin tildes ni mayúsculas).
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const matches = useMemo(() => filterByTitle(sessions ?? [], query), [sessions, query]);
  const { list: shown, hidden } = visibleSessions(matches, query, showAll);
  useEffect(() => {
    if (!open) {
      setQuery("");
      setShowAll(false);
    }
  }, [open]);

  const { width: screenWidth } = useWindowDimensions();
  const drawerWidth = drawerWidthFor(screenWidth);
  const translateX = useRef(new Animated.Value(-drawerWidth)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(translateX, {
        toValue: open ? 0 : -drawerWidth,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: open ? 1 : 0,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [open, drawerWidth, translateX, backdropOpacity]);

  const handleAction = (callback: () => void) => {
    impact(ImpactFeedbackStyle.Light);
    callback();
  };

  return (
    // `collapsable={false}`: sin vista propia, sus piezas quedan sueltas entre las del chat.
    <View style={styles.layer} pointerEvents={open ? "auto" : "none"} collapsable={false} testID="drawer-layer">
      <Animated.View
        style={[styles.backdrop, { opacity: backdropOpacity }]}
        onTouchEnd={onClose}
      />
      <Animated.View style={[styles.panel, { width: drawerWidth, transform: [{ translateX }] }]}>
        {/*
          2026-11-07 (prueba física): con muchas conversaciones, la lista de
          recientes era un ScrollView de 260 px DENTRO de otro ScrollView. En
          Android el de dentro no se desplaza sin nestedScrollEnabled: la lista
          quedaba cortada y no se podía mover. Ahora hay un único scroll, con
          la barra visible, y la lista ocupa lo que necesite.
        */}
        <ScrollView
          style={styles.scrollArea}
          testID="drawer-scroll"
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator
          persistentScrollbar
          keyboardShouldPersistTaps="handled"
        >
          {/* Brand Row */}
          <View style={styles.brandRow}>
            <Image source={require("../../assets/icon-nido.png")} style={styles.brandMascot} />
            <View style={styles.brandText}>
              <Text style={styles.title}>NIDO</Text>
              <Text style={styles.subtitle}>{t("drawer.subtitle")}</Text>
            </View>
          </View>

          {/* New Chat Button */}
          {onNewChat && (
            <Pressable accessibilityRole="button" accessibilityLabel={t("drawer.newChat")}
              style={styles.newChatBtn}
              onPress={() => {
                handleAction(() => {
                  onClose();
                  onNewChat();
                });
              }}
            >
              <NidoIcon name="new-chat" size={18} color={kc.buttonPrimaryText} />
              <Text style={styles.newChatLabel}>{t("drawer.newChat")}</Text>
            </Pressable>
          )}

          {/* Recent Sessions */}
          {sessions && sessions.length > 0 && (
            <>
              <Text style={styles.sectionHeading}>{t("drawer.recentSessions")}</Text>
              {sessions.length > 3 && (
                <View style={styles.searchBox}>
                  <NidoIcon name="search" size={16} color={colors.text.dim} />
                  <PrivateTextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder={t("drawer.searchPlaceholder")}
                    placeholderTextColor={colors.text.dim}
                    accessibilityLabel={t("drawer.searchLabel")}
                    style={styles.searchInput}
                    returnKeyType="search"
                  />
                </View>
              )}
              {matches.length === 0 && <Text style={styles.noMatches}>{t("drawer.noMatches")}</Text>}
              <View style={styles.sessionList} testID="drawer-session-list">
                {shown.map((s) => {
                  const active = s.id === activeSessionId;
                  return (
                    <Pressable accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      key={s.id}
                      style={[styles.sessionRow, active && styles.sessionRowActive]}
                      onPress={() => {
                        handleAction(() => {
                          onClose();
                          onSelectSession?.(s.id);
                        });
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sessionTitle} numberOfLines={2}>
                          {s.title}
                        </Text>
                        <Text style={styles.sessionTime}>{formatTimestamp(s.updatedAt, t)}</Text>
                      </View>
                      <Pressable accessibilityRole="button"
                        accessibilityLabel={t("drawer.deleteSession", { title: s.title })}
                        hitSlop={12}
                        style={styles.deleteBtn}
                        onPress={(e) => {
                          e.stopPropagation();
                          handleAction(() => onDeleteSession?.(s.id));
                        }}
                      >
                        <NidoIcon name="delete" size={14} />
                      </Pressable>
                    </Pressable>
                  );
                })}
              </View>
              {hidden > 0 && (
                <Pressable accessibilityRole="button"
                  accessibilityLabel={t("drawer.showAll", { count: hidden })}
                  style={styles.showAllBtn}
                  onPress={() => setShowAll(true)}
                >
                  <Text style={styles.showAllLabel}>{t("drawer.showAll", { count: hidden })}</Text>
                </Pressable>
              )}
              <View style={styles.divider} />
            </>
          )}

          {/* Navigation Items */}
          <Text style={styles.sectionHeading}>{t("drawer.shortcuts")}</Text>
          <View style={styles.itemList}>
            {items.map((item) => (
              <Pressable accessibilityRole="button"
                key={item.key}
                style={styles.item}
                onPress={() => {
                  handleAction(() => {
                    onClose();
                    item.onPress();
                  });
                }}
              >
                <NidoIcon name={item.icon} size={20} />
                <Text style={styles.itemLabel}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>

        <DrawerFooterStats visible={open} />
      </Animated.View>
    </View>
  );
});

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
  // En Android el toque va antes a quien tiene elevación, aunque quede debajo:
  // la caja de escribir (elevación 1) se quedaba los toques y arrastres de la
  // parte de abajo del menú. Va por encima de todo menos del aviso (Toast, 10).
  layer: { ...StyleSheet.absoluteFill, zIndex: 9, elevation: 9 },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg.modalOverlay,
  },
  panel: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.bg.black,
    paddingTop: 56,
    paddingHorizontal: 16,
    borderTopRightRadius: 24,
    borderBottomRightRadius: 24,
  },
  // La barra de desplazarse va por la orilla del panel, no encima de los botones.
  scrollArea: { flex: 1, marginRight: -12 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 16 },
  brandText: { flex: 1, flexShrink: 1 },
  brandMascot: { width: 44, height: 44, borderRadius: 14 },
  title: {
    ...typography.ui.title,
    color: colors.text.heading,
  },
  subtitle: { ...typography.ui.caption, color: colors.text.secondary, marginTop: 1 },
  newChatBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 9999,
    backgroundColor: k.buttonPrimaryBg,
    marginBottom: 16,
  },
  newChatLabel: { ...typography.ui.body, color: k.buttonPrimaryText, fontWeight: "600" },
  sectionHeading: {
    // 0.1.118 (UI nueva): rótulo en minúscula de frase, como surfaces.sectionLabel.
    ...typography.ui.caption,
    color: colors.text.secondary,
    fontWeight: "700",
    letterSpacing: 0.2,
    marginBottom: 6,
    marginTop: 4,
    marginLeft: 4,
  },
  sessionList: {},
  showAllBtn: { minHeight: 48, justifyContent: "center", paddingHorizontal: 12, borderRadius: 12 },
  showAllLabel: { ...typography.ui.body, color: k.accentText, fontWeight: "600" },
  scrollContent: { paddingBottom: 24, paddingRight: 12 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 12,
    marginBottom: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.bg.surface,
  },
  searchInput: { flex: 1, ...typography.ui.body, color: colors.text.primary, paddingVertical: 8 },
  noMatches: { ...typography.ui.subtext, color: colors.text.secondary, marginLeft: 4, marginBottom: 6 },
  deleteBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  sessionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  sessionRowActive: { backgroundColor: k.accentSoft },
  sessionTitle: { ...typography.ui.body, color: colors.text.primary, fontWeight: "500" },
  sessionTime: { ...typography.ui.micro, color: colors.text.dim, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.border.subtle, marginVertical: 12 },
  itemList: { gap: 4 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  itemLabel: { ...typography.ui.body, color: colors.text.primary, fontWeight: "500", flexShrink: 1 },
});
};
