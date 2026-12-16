/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { cardinalOf } from "../../maps/heading";
import { useTheme } from "../theme";
import { scaledFont } from "../theme/scaledFont";

/**
 * Mapas sin red: la rosa de la brújula. Gira al revés que el teléfono para
 * que la N señale siempre el norte (verdadero cuando hay posición para
 * corregir la declinación; magnético si no). El mapa va con el norte arriba.
 */
export function CompassRose({ headingDeg, size = 72 }: { headingDeg: number | null; size?: number }) {
  const { t } = useTranslation();
  const { typography } = useTheme();
  // La rosa mide lo mismo con cualquier tamaño de letra: la letra crece
  // con la elegida en NIDO hasta un cuarto del diámetro.
  const letterSize = { fontSize: Math.min(scaledFont(typography, 12), size / 4) };
  const known = headingDeg !== null && Number.isFinite(headingDeg);
  const deg = known ? Math.round(headingDeg as number) % 360 : 0;
  const cardinal = known ? t(`mapScreen.cardinal.${cardinalOf(deg)}`) : "";
  return (
    <View
      style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={known ? t("mapScreen.compass.a11y", { degrees: deg, cardinal }) : t("mapScreen.compass.none")}
    >
      <View style={[StyleSheet.absoluteFill, styles.center, { transform: [{ rotate: `${-deg}deg` }] }]}>
        <Text style={[styles.letter, letterSize, styles.north, { top: 4 }]}>{t("mapScreen.cardinal.n")}</Text>
        <Text style={[styles.letter, letterSize, { bottom: 4 }]}>{t("mapScreen.cardinal.s")}</Text>
        <Text style={[styles.letter, letterSize, styles.side, { left: 6 }]}>{t("mapScreen.cardinal.w")}</Text>
        <Text style={[styles.letter, letterSize, styles.side, { right: 6 }]}>{t("mapScreen.cardinal.e")}</Text>
        <View style={styles.needleNorth} />
        <View style={styles.needleSouth} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    backgroundColor: "rgba(255, 255, 255, 0.92)",
    borderWidth: 2,
    borderColor: "#15201A",
    overflow: "hidden",
  },
  center: { alignItems: "center", justifyContent: "center" },
  letter: { position: "absolute", fontWeight: "700", color: "#15201A" },
  side: { top: "50%", marginTop: -8 },
  north: { color: "#B42318" },
  needleNorth: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderBottomWidth: 16,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "#B42318",
    marginBottom: 0,
  },
  needleSouth: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 16,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: "#15201A",
  },
});
