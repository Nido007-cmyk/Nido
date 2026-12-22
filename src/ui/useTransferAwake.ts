/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { useEffect } from "react";
import { activateKeepAwake, deactivateKeepAwake } from "expo-keep-awake";

export const TRANSFER_AWAKE_TAG = "nido-pack-transfer";

/** Pantalla encendida mientras un paquete avanza; en pausa se suelta. */
export function useTransferAwake(moving: boolean): void {
  useEffect(() => {
    if (!moving) return;
    activateKeepAwake(TRANSFER_AWAKE_TAG);
    return () => {
      deactivateKeepAwake(TRANSFER_AWAKE_TAG);
    };
  }, [moving]);
}
