/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * NidoTabBar: la fila de pestañas de la pantalla NIDO (Chats,
 * Contactos, Enlace, Negociaciones, Packs), como control
 * segmentado.
 *
 * 0.1.89 — hasta la 0.1.88 la fila vivía dentro de NidoScreen con
 * cinco columnas iguales (flex: 1) y el texto sin límite de
 * líneas: en la Tab A9+ del dueño, «Negociaciones», la etiqueta
 * larga en los tres idiomas, no cabía en su quinta parte al
 * tamaño de letra del aparato y la palabra se partía en dos
 * líneas, con la «s» colgando sola (foto del dueño, 2026-11-09).
 * Ahora cada pestaña mide lo que su etiqueta necesita (flexGrow
 * con base automática, sin encogerse nunca), la etiqueta va en
 * una sola línea y la fila vive en un ScrollView horizontal sin
 * indicador: cuando todo cabe se ve repartida como siempre, y
 * cuando no cabe (teléfono estrecho o letra agrandada) la fila
 * se desplaza, pero ninguna etiqueta se parte, se trunca ni se
 * encoge. Extraída a componente propio para que esa garantía
 * tenga su regresión de componente directa.
 */
import React, { useMemo } from "react";
import { ScrollView, StyleSheet, Text, useWindowDimensions } from "react-native";
import { Pressable } from "./components/Pressable";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import { radius, SPARE, TOUCH } from "./kit/theme";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { calmShadows, calmSpacing } from "./theme/calm";

export interface NidoTabBarItem {
  key: string;
  label: string;
}

interface NidoTabBarProps {
  tabs: ReadonlyArray<NidoTabBarItem>;
  activeKey: string;
  onSelect: (key: string) => void;
}

export function NidoTabBar({ tabs, activeKey, onSelect }: NidoTabBarProps) {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  // En un teléfono las cinco caben más juntas; con el aire de una tableta,
  // «Paquetes» quedaba fuera sin que nada lo dijera.
  const snug = useWindowDimensions().width < 440;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.frame}
      contentContainerStyle={styles.tabs}
    >
      {tabs.map(({ key, label }) => {
        const active = key === activeKey;
        return (
          <Pressable
            key={key}
            onPress={() => onSelect(key)}
            style={[styles.tab, snug && styles.tabSnug, active && styles.tabActive]}
            // El segmento mide TOUCH - 4 dentro de una pista con 2 de relleno: el toque alcanza 48.
            hitSlop={{ top: 2, bottom: 2 }}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    // El marco (fondo, radio y márgenes) va en la ventana del
    // ScrollView: queda fijo mientras el contenido se desplaza.
    // No se encoge: con un aviso largo encima, la fila salía cortada por la mitad.
    frame: {
      flexGrow: 0,
      flexShrink: 0,
      backgroundColor: k.bgSunken,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: k.borderDefault,
      marginHorizontal: calmSpacing.comfortable,
      marginVertical: calmSpacing.cozy,
    },
    tabs: { flexDirection: "row", flexGrow: 1, padding: 2, gap: 2 },
    tab: {
      flexGrow: 1,
      flexBasis: "auto",
      flexShrink: 0,
      minHeight: TOUCH - 4,
      paddingVertical: calmSpacing.cozy,
      paddingHorizontal: calmSpacing.comfortable,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: "transparent",
    },
    tabSnug: { paddingHorizontal: 6, minWidth: TOUCH },
    // La elegida se ve igual que en el control segmentado del kit.
    tabActive: { backgroundColor: k.bgSurface, borderColor: k.borderElevated, ...calmShadows.whisper },
    tabText: { ...typography.ui.subtext, color: colors.text.secondary, ...SPARE },
    tabTextActive: { color: colors.text.primary, fontWeight: "700" },
  });
};
