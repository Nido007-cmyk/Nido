/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { activateKeepAwake, deactivateKeepAwake } from "expo-keep-awake";
import { useEffect, useRef, useState } from "react";
import { distanceM } from "../../maps/places";

/**
 * N-10 (2026-12-21): la pantalla sigue encendida mientras NIDO guía.
 *
 * La ubicación solo vive con la pantalla abierta (promesa de privacidad), así
 * que al apagarse sola a los 30 segundos la guía se callaba a mitad de camino,
 * sin decirlo. Se suelta al llegar, al terminar la guía y tras un rato sin
 * moverse, para no vaciar la batería de un teléfono olvidado en la mesa.
 */
export const GUIDE_AWAKE_TAG = "nido-map-guide";
export const GUIDE_IDLE_MS = 15 * 60_000;
export const GUIDE_MOVE_M = 25;

export function useGuideAwake(guiding: boolean, fix: { latitude: number; longitude: number } | null): void {
  const anchor = useRef<{ latitude: number; longitude: number } | null>(null);
  const [leg, setLeg] = useState(0);
  const lat = fix?.latitude;
  const lon = fix?.longitude;

  // Cada tramo andado de verdad renueva el plazo; el temblor del GPS no.
  useEffect(() => {
    if (!guiding || lat === undefined || lon === undefined) return;
    const a = anchor.current;
    if (a && distanceM(a.latitude, a.longitude, lat, lon) < GUIDE_MOVE_M) return;
    anchor.current = { latitude: lat, longitude: lon };
    setLeg((n) => n + 1);
  }, [guiding, lat, lon]);

  useEffect(() => {
    if (!guiding) return;
    activateKeepAwake(GUIDE_AWAKE_TAG);
    const timer = setTimeout(() => deactivateKeepAwake(GUIDE_AWAKE_TAG), GUIDE_IDLE_MS);
    return () => {
      clearTimeout(timer);
      deactivateKeepAwake(GUIDE_AWAKE_TAG);
    };
  }, [guiding, leg]);
}
