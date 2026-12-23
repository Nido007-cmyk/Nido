/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** true mientras haya un lector de pantalla encendido (TalkBack). Cambia en vivo. */
import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((v) => {
        if (alive) setOn(v);
      })
      .catch(() => {}); // silencio-justificado: sin la respuesta se sigue como sin lector, y el aviso de abajo lo corrige.
    const sub = AccessibilityInfo.addEventListener("screenReaderChanged", (v: boolean) => setOn(v));
    return () => {
      alive = false;
      sub?.remove?.();
    };
  }, []);
  return on;
}
