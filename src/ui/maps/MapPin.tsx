/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React from "react";
import { StyleSheet, View } from "react-native";

/** El rojo del destino en el mapa, en la guía y en la leyenda. */
export const GOAL_RED = "#B42318";

/** Ancho del pin para un alto dado. La punta está abajo, en el centro. */
export const pinWidth = (height: number): number => (height * 34) / 44;

/** El pin del destino. El mismo dibujo en el mapa, en la leyenda y bajo el mapa. */
export function MapPin({ height }: { height: number }) {
  const w = pinWidth(height);
  const k = height / 44;
  const tip = 9 * k;
  return (
    <View style={{ width: w, height }}>
      <View
        style={[
          styles.tip,
          { top: w - tip, left: w / 2 - tip, borderLeftWidth: tip, borderRightWidth: tip, borderTopWidth: height - w + tip },
        ]}
      />
      <View style={[styles.head, { width: w, height: w, borderRadius: w / 2, borderWidth: Math.max(1.5, 3 * k) }]}>
        <View style={{ width: 10 * k, height: 10 * k, borderRadius: 5 * k, backgroundColor: "#FFFFFF" }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: "center", justifyContent: "center", borderColor: "#FFFFFF", backgroundColor: GOAL_RED },
  tip: {
    position: "absolute",
    width: 0,
    height: 0,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: GOAL_RED,
  },
});
