/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { cardinalOf } from "../../maps/heading";

/**
 * Mapas sin red: la rosa de la brújula. Gira al revés que el teléfono para
 * que la N señale siempre el norte (verdadero cuando hay posición para
 * corregir la declinación; magnético si no). El mapa va con el norte arriba.
 *
 * 0.1.151 (fotos del dueño, Tab A9+): las letras seguían la escala de letra
 * del sistema dentro de un círculo fijo y se amontonaban en el centro, sobre
 * la aguja. Ahora la rosa es un dibujo con medidas propias del círculo:
 * - cada letra tiene su caja con las dos coordenadas fijadas, en el borde,
 *   y tamaño fijo proporcional al círculo (allowFontScaling false);
 * - marcas en el aro en las cuatro diagonales (en los puntos cardinales
 *   ya está la letra);
 * - aguja en rombo (roja al norte, oscura al sur) con un eje en el centro,
 *   más corta que el hueco que dejan las letras, para que nunca las pise.
 * Los grados y el punto cardinal, que sí se leen, van en la tarjeta de la
 * brújula con la letra de la persona, y el lector de pantalla oye la rosa.
 */
export const ROSE_TICKS = [45, 135, 225, 315] as const;
export const ROSE_BORDER = 2;

export function roseGeometry(size: number) {
  // Todo se mide dentro del aro: el borde ocupa ROSE_BORDER por lado.
  const inner = size - 2 * ROSE_BORDER;
  const box = Math.round(size * 0.24);
  const fontSize = Math.round(size * 0.17);
  const inset = Math.round(size * 0.06);
  const half = (inner - box) / 2;
  // La aguja vive entre las cajas de N y S: su mitad no pasa del borde
  // interior de esas cajas.
  const needleHalf = Math.floor(inner / 2 - inset - box - 1);
  return {
    inner,
    box,
    fontSize,
    needleHalf,
    needleWidth: Math.max(4, Math.round(size * 0.08)),
    letters: {
      n: { top: inset, left: half },
      s: { bottom: inset, left: half },
      w: { left: inset, top: half },
      e: { right: inset, top: half },
    },
  } as const;
}

/** Sin lectura: qué dice la rosa. B-4: al arrancar es «esperando», no «no hay brújula». */
const UNKNOWN_KEY = {
  waiting: "mapScreen.compass.waiting",
  none: "mapScreen.compass.none",
  failed: "mapScreen.compass.failed",
} as const;

export function CompassRose({
  headingDeg,
  size = 80,
  unknown = "waiting",
}: {
  headingDeg: number | null;
  size?: number;
  /** Lo que pasa con la brújula mientras no hay lectura. */
  unknown?: keyof typeof UNKNOWN_KEY;
}) {
  const { t } = useTranslation();
  const g = roseGeometry(size);
  const known = headingDeg !== null && Number.isFinite(headingDeg);
  const deg = known ? Math.round(headingDeg as number) % 360 : 0;
  const cardinal = known ? t(`mapScreen.cardinal.${cardinalOf(deg)}`) : "";
  const tickBox = { width: g.inner, height: g.inner };
  return (
    <View
      style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={known ? t("mapScreen.compass.a11y", { degrees: deg, cardinal }) : t(UNKNOWN_KEY[unknown])}
    >
      <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${-deg}deg` }] }]}>
        {ROSE_TICKS.map((a) => (
          <View key={a} style={[styles.tickLayer, tickBox, { transform: [{ rotate: `${a}deg` }] }]}>
            <View style={styles.tick} />
          </View>
        ))}
        {(["n", "s", "w", "e"] as const).map((k) => (
          <View key={k} style={[styles.letterBox, { width: g.box, height: g.box }, g.letters[k]]}>
            <Text
              allowFontScaling={false}
              style={[styles.letter, { fontSize: g.fontSize, lineHeight: g.box }, k === "n" && styles.north]}
            >
              {t(`mapScreen.cardinal.${k}`)}
            </Text>
          </View>
        ))}
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <View
            style={[
              styles.needleNorth,
              { borderLeftWidth: g.needleWidth, borderRightWidth: g.needleWidth, borderBottomWidth: g.needleHalf },
            ]}
          />
          <View
            style={[
              styles.needleSouth,
              { borderLeftWidth: g.needleWidth, borderRightWidth: g.needleWidth, borderTopWidth: g.needleHalf },
            ]}
          />
        </View>
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <View style={styles.pivot} />
        </View>
      </View>
    </View>
  );
}

const INK = "#15201A";
const RED = "#B42318";

const styles = StyleSheet.create({
  ring: {
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    borderWidth: ROSE_BORDER,
    borderColor: INK,
    overflow: "hidden",
    elevation: 3,
  },
  center: { alignItems: "center", justifyContent: "center" },
  tickLayer: { position: "absolute", top: 0, left: 0, alignItems: "center" },
  tick: { width: 2, height: 6, marginTop: 1, backgroundColor: INK, opacity: 0.6 },
  letterBox: { position: "absolute", alignItems: "center", justifyContent: "center" },
  letter: { fontWeight: "700", color: INK, textAlign: "center", includeFontPadding: false },
  north: { color: RED },
  needleNorth: {
    width: 0,
    height: 0,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: RED,
  },
  needleSouth: {
    width: 0,
    height: 0,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: INK,
  },
  pivot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: INK,
  },
});
