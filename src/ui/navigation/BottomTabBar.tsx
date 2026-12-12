/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * 0.1.55: barra inferior Chat · Emergencia · Biblioteca · NIDO · Ajustes.
 * Cada sección principal queda a un toque.
 *
 * UI común (2026-12-12): hecha con el kit. Cada pestaña mide 48 dp o más
 * de alto y la etiqueta usa el papel caption (12, nunca menos). La
 * pestaña elegida lleva su pastilla verde suave, texto en negrita y una
 * marca dorada corta encima, para que se distinga sin depender del color.
 * Emergencia va siempre en rojo, elegida o no: se tiene que encontrar
 * con prisa.
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Pressable } from "../components/Pressable";
import { NidoIcon } from "../components/icons/NidoIcon";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { fontFace, radius, space, TOUCH, useKit, type KitColors } from "../kit/theme";
import { MAIN_TABS, TAB_ICON, TAB_LABEL_KEY, type MainTab } from "./tabs";

/** Colores de una pestaña: los usa la barra y los mide la prueba. */
export function tabColors(tab: MainTab, selected: boolean, c: KitColors): { icon: string; label: string; pill: string } {
  if (tab === "emergency") return { icon: c.danger, label: selected ? c.dangerText : c.textSecondary, pill: selected ? c.dangerSoft : "transparent" };
  return { icon: selected ? c.accentText : c.textSecondary, label: selected ? c.accentText : c.textSecondary, pill: selected ? c.accentSoft : "transparent" };
}

export function BottomTabBar({ active, onSelect }: { active: MainTab; onSelect: (tab: MainTab) => void }) {
  const kit = useKit();
  const { t } = useTranslation();

  return (
    <View style={[styles.bar, { backgroundColor: kit.c.bgSurface, borderTopColor: kit.c.borderDefault }]} accessibilityRole="tablist">
      {MAIN_TABS.map((tab) => {
        const selected = tab === active;
        const col = tabColors(tab, selected, kit.c);
        return (
          <Pressable
            key={tab}
            testID={`tab-${tab}`}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={t(TAB_LABEL_KEY[tab])}
            onPress={() => {
              if (selected) return;
              impact(ImpactFeedbackStyle.Light);
              onSelect(tab);
            }}
            style={styles.item}
          >
            <View style={[styles.mark, { backgroundColor: selected ? kit.c.accentGold : "transparent" }]} />
            <View style={[styles.pill, { backgroundColor: col.pill }]}>
              <NidoIcon name={TAB_ICON[tab]} size={24} color={col.icon} />
            </View>
            {/* Auditoría 0.1.79: en pantallas de 320 dp o con letra grande,
                «Emergência»/«Biblioteca» se cortaban: la letra se reduce un
                poco antes de cortar, sin bajar de 12. */}
            <Text
              style={[kit.text("caption"), { color: col.label }, selected && fontFace("sans", 700)]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.92}
              maxFontSizeMultiplier={1.4}
            >
              {t(TAB_LABEL_KEY[tab])}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: space[2],
  },
  item: {
    flex: 1,
    minHeight: TOUCH + space[4],
    alignItems: "center",
    justifyContent: "flex-start",
    gap: space[1],
    paddingHorizontal: 2,
  },
  mark: { width: 20, height: 3, borderBottomLeftRadius: radius.sm, borderBottomRightRadius: radius.sm, marginBottom: space[1] },
  pill: {
    width: 60,
    height: 32,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
});
