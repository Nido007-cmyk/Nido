/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React from "react";
import { View } from "react-native";
import type { StepKind } from "../../maps/routing";

/** El trazo de cada maniobra, en una caja de 100 x 100; la flecha va al final. */
type Point = readonly [number, number];
const turn = (deg: number): Point[] => {
  const a = (deg * Math.PI) / 180;
  return [[50, 92], [50, 52], [50 + 34 * Math.sin(a), 52 - 34 * Math.cos(a)]];
};
export const MANEUVER_PATHS: Record<Exclude<StepKind, "arrive">, readonly Point[]> = {
  depart: [[50, 88], [50, 18]],
  straight: [[50, 92], [50, 18]],
  "slight-left": turn(-35),
  "slight-right": turn(35),
  left: turn(-90),
  right: turn(90),
  "sharp-left": turn(-140),
  "sharp-right": turn(140),
  "u-turn": [[68, 92], [68, 32], [32, 32], [32, 70]],
};

/** La flecha del próximo giro, dibujada con vistas (sin dependencias). */
export function ManeuverIcon({ kind, size, color }: { kind: StepKind; size: number; color: string }) {
  const k = size / 100;
  const stroke = 13 * k;
  if (kind === "arrive") {
    return (
      <View testID="maneuver-arrive" style={{ width: size, height: size }}>
        <View style={{ position: "absolute", left: 26 * k, top: 12 * k, width: 9 * k, height: 78 * k, borderRadius: 5 * k, backgroundColor: color }} />
        <View style={{ position: "absolute", left: 32 * k, top: 14 * k, width: 48 * k, height: 34 * k, borderTopRightRadius: 5 * k, borderBottomRightRadius: 5 * k, backgroundColor: color }} />
      </View>
    );
  }
  const pts = MANEUVER_PATHS[kind].map(([x, y]) => ({ x: x * k, y: y * k }));
  const end = pts[pts.length - 1];
  const before = pts[pts.length - 2];
  const headDeg = (Math.atan2(end.y - before.y, end.x - before.x) * 180) / Math.PI + 90;
  const head = 36 * k;
  return (
    <View testID={`maneuver-${kind}`} style={{ width: size, height: size }}>
      {pts.slice(0, -1).map((a, i) => {
        const b = pts[i + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        return (
          <View
            key={i}
            style={{
              position: "absolute",
              left: (a.x + b.x) / 2 - len / 2 - stroke / 2,
              top: (a.y + b.y) / 2 - stroke / 2,
              width: len + stroke,
              height: stroke,
              borderRadius: stroke / 2,
              backgroundColor: color,
              transform: [{ rotate: `${deg}deg` }],
            }}
          />
        );
      })}
      {kind === "depart" ? (
        <View style={{ position: "absolute", left: pts[0].x - 11 * k, top: pts[0].y - 11 * k, width: 22 * k, height: 22 * k, borderRadius: 11 * k, backgroundColor: color }} />
      ) : null}
      <View
        style={{
          position: "absolute",
          left: end.x - head / 2,
          top: end.y - head / 2,
          width: head,
          height: head,
          alignItems: "center",
          transform: [{ rotate: `${headDeg}deg` }],
        }}
      >
        <View
          style={{
            width: 0,
            height: 0,
            borderLeftWidth: head / 2,
            borderRightWidth: head / 2,
            borderBottomWidth: head * 0.8,
            borderLeftColor: "transparent",
            borderRightColor: "transparent",
            borderBottomColor: color,
          }}
        />
      </View>
    </View>
  );
}
