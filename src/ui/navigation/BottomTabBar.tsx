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
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { Pressable } from "../components/Pressable";
import { NidoIcon } from "../components/icons/NidoIcon";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { fontFace, radius, space, SPARE, TOUCH, useKit } from "../kit/theme";
import { MAIN_TABS, TAB_ICON, TAB_LABEL_KEY, tabColors, type MainTab } from "./tabs";

/** Cuánto puede encogerse la etiqueta para caber entera (ver comentario abajo). */
export const TAB_LABEL_MIN_FONT_SCALE = 0.55;

export const BottomTabBar = React.memo(function BottomTabBar({ active, onSelect }: { active: MainTab; onSelect: (tab: MainTab) => void }) {
  const kit = useKit();
  const { t } = useTranslation();
  const under = React.useContext(SafeAreaInsetsContext)?.bottom ?? 0;

  return (
    <View style={[styles.bar, { backgroundColor: kit.c.bgSurface, borderTopColor: kit.c.borderDefault }]} accessibilityRole="tablist" testID="tab-bar">
      {/* La franja de los gestos de Android la pinta la pantalla con el color
          de la página: bajo la barra se veía una tira de otro color. */}
      {under > 0 && (
        <View pointerEvents="none" testID="tab-bar-under" style={[styles.under, { height: under, backgroundColor: kit.c.bgSurface }]} />
      )}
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
            {/* collapsable={false}: Android se ahorra las vistas sin color, y al elegir
                la pestaña creaba estas dos solo con el color nuevo, sin sus esquinas:
                la pastilla salía cuadrada (tablet emulada, 2026-12-23). */}
            <View collapsable={false} style={[styles.mark, { backgroundColor: selected ? kit.c.accentGold : "transparent" }]} />
            <View collapsable={false} style={[styles.pill, { backgroundColor: col.pill }]}>
              <NidoIcon name={TAB_ICON[tab]} size={24} color={col.icon} />
            </View>
            {/* Auditoría 0.1.79: en pantallas de 320 dp o con letra grande,
                «Emergência»/«Biblioteca» se cortaban: la letra se reduce un
                poco antes de cortar, sin bajar de 12.
                Auditoría de UI 2026-12-15: con 0.92 no bastaba. En 360 dp cada
                pestaña tiene 68 px y «Emergencia» en negrita ocupa 66 px a 12;
                con la letra grande (15) o la del sistema al 130 % se cortaba en
                «Emergen…». Ahora puede reducirse hasta lo que haga falta para
                caber, que con las etiquetas de hoy nunca baja de 12 px
                (tabBarLabels.test.ts vigila que sigan siendo cortas). */}
            <Text
              style={[kit.text("caption"), SPARE, { color: col.label }, selected && fontFace("sans", 700)]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={TAB_LABEL_MIN_FONT_SCALE}
              maxFontSizeMultiplier={1.4}
            >
              {t(TAB_LABEL_KEY[tab])}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: space[2],
  },
  under: { position: "absolute", top: "100%", left: 0, right: 0 },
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
