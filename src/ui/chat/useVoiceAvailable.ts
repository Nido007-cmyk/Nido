/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { useEffect, useState } from "react";
import { voiceInputAvailability } from "../../voice/VoiceInput";

/**
 * V-9: la disponibilidad real de la entrada de voz (la misma que usa el
 * botón de dictado): el chip de conversación no se pinta si en este
 * teléfono no hay forma de dictar. Hasta saberlo, se pinta como siempre.
 *
 * VN-14 (auditoría del 23 dic): se vuelve a mirar cada vez que el chat
 * vuelve a la pantalla. Antes se miraba una vez al montar la pantalla de
 * chat, que no se desmonta al ir a Ajustes: quien descargaba Whisper en
 * Ajustes › Voz en un teléfono sin reconocedor no veía el chip hasta
 * reiniciar la app, y quien lo borraba lo seguía viendo.
 */
export function useVoiceAvailable(chatOnScreen: boolean): boolean {
  const [available, setAvailable] = useState(true);
  useEffect(() => {
    if (!chatOnScreen) return;
    let live = true;
    voiceInputAvailability()
      .then((a) => {
        if (live) setAvailable(a.available);
      })
      .catch(() => {
        if (live) setAvailable(false);
      });
    return () => {
      live = false;
    };
  }, [chatOnScreen]);
  return available;
}
