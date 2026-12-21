/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Las muestras de la leyenda que no son un punto de ayuda: posición,
 * ruta, calles, escudos, sentido único y zonas. Cada muestra replica
 * la forma, el color y la caja que el mapa dibuja de verdad:
 * - posición, precisión, cono, línea y anillo: los de TileMapView.tsx
 *   (punto de 18, cono de 64, anillo de 40, rojo #B42318);
 * - calles, sendas, ferrocarril y zonas: los colores de
 *   scripts/build-map-pack.py (constructor), escritos aquí una sola
 *   vez; si el constructor cambia un color, esta leyenda debe seguir.
 * Las muestras de línea y zona van sobre el color de tierra del mapa
 * (#F2EFE9) con un borde fino oscuro, como se ven en la tesela.
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme";
import { scaledFont } from "../theme/scaledFont";

const LAND = "#F2EFE9";
const BLUE = "#1A73E8";
const GOAL_RED = "#B42318";
const CASING = "#BEB6AC";
const FRAME_BORDER = "rgba(21, 32, 26, 0.35)";

/** Tu posición con el cono de hacia dónde miras (TileMapView: DOT 18, CONE 64). */
export function SampleYou() {
  return (
    <View style={styles.youWrap}>
      <View style={styles.cone} />
      <View style={styles.youDot} />
    </View>
  );
}

/** El círculo de precisión del GPS con su punto dentro. */
export function SampleAccuracy() {
  return (
    <View style={styles.accuracyWrap}>
      <View style={styles.accuracyCircle} />
      <View style={styles.accuracyDot} />
    </View>
  );
}

/** La línea roja con su caja blanca llegando al anillo del destino. */
export function SampleRoute() {
  return (
    <View style={styles.frame}>
      <View style={styles.routeLineWrap}>
        <View style={styles.routeCasing} />
        <View style={styles.routeLine} />
      </View>
      <View style={styles.goalRing} />
    </View>
  );
}

/** La N de la rosa: el mapa siempre va con el norte arriba. */
export function SampleNorth() {
  const { typography } = useTheme();
  return (
    <View style={styles.northWrap}>
      <Text style={[styles.northLetter, { fontSize: scaledFont(typography, 13) }]}>N</Text>
      <View style={styles.northArrow} />
    </View>
  );
}

function RoadFrame({ children }: { children: React.ReactNode }) {
  return <View style={styles.frame}>{children}</View>;
}

function HLine({ color, height, top }: { color: string; height: number; top: number }) {
  return <View style={[styles.hline, { backgroundColor: color, height, top }]} />;
}

/** Autopista y vía rápida: los dos naranjas altos de la jerarquía. */
export function SampleMotorway() {
  return (
    <RoadFrame>
      <HLine color="#E8925C" height={6} top={6} />
      <HLine color="#F0AA6E" height={5} top={17} />
    </RoadFrame>
  );
}

/** Una carretera de un solo color (primaria, secundaria, ferrocarril). */
export function SampleRoad({ color, height = 6 }: { color: string; height?: number }) {
  return (
    <RoadFrame>
      <HLine color={color} height={height} top={14 - height / 2} />
    </RoadFrame>
  );
}

/** Calle local: línea blanca con su caja, como la salva el constructor. */
export function SampleLocal() {
  return (
    <RoadFrame>
      <HLine color={CASING} height={8} top={10} />
      <HLine color="#FFFFFF" height={5} top={11.5} />
    </RoadFrame>
  );
}

/** Calle peatonal (banda) y senda (línea fina), las dos de ir a pie. */
export function SamplePedestrianPath() {
  return (
    <RoadFrame>
      <HLine color="#EEECF0" height={7} top={5} />
      <HLine color="#C8AC96" height={3} top={19} />
    </RoadFrame>
  );
}

/** El «escudo» real del mapa: un rótulo blanco con el número de la vía. */
export function SampleHighwayNumber() {
  const { typography } = useTheme();
  return (
    <View style={styles.shield}>
      <Text style={[styles.shieldText, { fontSize: scaledFont(typography, 12) }]}>I-10</Text>
    </View>
  );
}

/** Sentido único: la flecha gris sobre una calle local. */
export function SampleOneWay() {
  return (
    <RoadFrame>
      <HLine color={CASING} height={8} top={10} />
      <HLine color="#FFFFFF" height={5} top={11.5} />
      <View style={styles.oneWayArrow} />
    </RoadFrame>
  );
}

/** Agua: el relleno y la línea de río o canal en la misma muestra. */
export function SampleWater() {
  return (
    <View style={[styles.frame, { backgroundColor: "#AAD3DF" }]}>
      <HLine color="#78B4CD" height={3} top={12.5} />
    </View>
  );
}

/** Una zona de un solo color (parque, bosque, recintos). */
export function SampleArea({ fill }: { fill: string }) {
  return <View style={[styles.frame, { backgroundColor: fill }]} />;
}

/** Edificios: bloques con su borde, como se rellenan desde zoom 15. */
export function SampleBuildings() {
  return (
    <View style={[styles.frame, styles.buildings]}>
      <View style={[styles.building, { width: 8, height: 11 }]} />
      <View style={[styles.building, { width: 10, height: 16 }]} />
      <View style={[styles.building, { width: 7, height: 9 }]} />
    </View>
  );
}

/** Las demás zonas, agrupadas: no se distinguen a plena luz. */
export function SampleOtherAreas() {
  return (
    <View style={[styles.frame, styles.otherAreas]}>
      {["#ECE9E3", "#F7E9E6", "#EAE6EE", "#F0EED8"].map((c) => (
        <View key={c} style={[styles.otherSwatch, { backgroundColor: c }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: 40,
    height: 28,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: FRAME_BORDER,
    backgroundColor: LAND,
    overflow: "hidden",
  },
  hline: { position: "absolute", left: 0, right: 0 },
  youWrap: { width: 40, height: 36, alignItems: "center" },
  cone: {
    position: "absolute",
    top: 0,
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderBottomWidth: 20,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "rgba(26, 115, 232, 0.55)",
  },
  youDot: {
    position: "absolute",
    top: 13,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: BLUE,
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  accuracyWrap: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  accuracyCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(26, 115, 232, 0.15)",
    borderWidth: 1,
    borderColor: "rgba(26, 115, 232, 0.45)",
  },
  accuracyDot: { position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: BLUE },
  routeLineWrap: { position: "absolute", left: 0, top: 0, bottom: 0, width: 18, justifyContent: "center" },
  routeCasing: { height: 6, borderRadius: 3, backgroundColor: "rgba(255, 255, 255, 0.9)" },
  routeLine: { position: "absolute", left: 0, right: 0, top: 12.5, height: 3, borderRadius: 1.5, backgroundColor: GOAL_RED },
  goalRing: {
    position: "absolute",
    right: 1,
    top: 3,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    borderColor: GOAL_RED,
    backgroundColor: "rgba(180, 35, 24, 0.08)",
  },
  northWrap: { width: 40, height: 28, alignItems: "center", justifyContent: "center", gap: 1 },
  northLetter: { fontWeight: "700", color: GOAL_RED },
  northArrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderBottomWidth: 8,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "#282E3C",
  },
  shield: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#282E3C",
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  shieldText: { fontWeight: "700", color: "#282E3C" },
  oneWayArrow: {
    position: "absolute",
    top: 10,
    left: 16,
    width: 0,
    height: 0,
    borderTopWidth: 4,
    borderBottomWidth: 4,
    borderLeftWidth: 8,
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderLeftColor: "#82828C",
  },
  buildings: { flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 2, paddingBottom: 3 },
  building: { backgroundColor: "#D9D0C9", borderWidth: 1, borderColor: "#C4B6AB" },
  otherAreas: { flexDirection: "row" },
  otherSwatch: { flex: 1, height: "100%" },
});
