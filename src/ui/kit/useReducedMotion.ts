/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «Quitar animaciones» de Android: true cuando la persona lo tiene puesto.
 * Cambia en vivo si lo cambia mientras la app está abierta. Con él puesto,
 * el kit no mueve nada: solo funde, en motion.reduced.
 */
import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { motion } from "./theme";

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (alive) setReduced(v);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (v: boolean) => setReduced(v));
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return reduced;
}

/** Duración de una transición: la del token, o la de fundido si se reduce el movimiento. */
export function motionMs(kind: "fast" | "base" | "slow", reduced: boolean): number {
  return reduced ? motion.reduced : motion[kind];
}

/** Distancia de un desplazamiento: cero si se reduce el movimiento. */
export function motionDistance(reduced: boolean, wanted: number = motion.distanceMin): number {
  if (reduced) return 0;
  return Math.min(motion.distanceMax, Math.max(motion.distanceMin, wanted));
}
