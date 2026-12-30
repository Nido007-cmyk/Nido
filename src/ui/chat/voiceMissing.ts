/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { Alert } from "../kit/alert";
import { voiceInputAvailability } from "../../voice/VoiceInput";

/**
 * Quien toca «Hablar» en el widget o llama a NIDO como asistente en un
 * teléfono sin reconocedor de voz veía abrirse el chat y nada más. Ahora se le
 * dice por qué, con el camino al dictado que NIDO descarga aparte.
 * Devuelve si al final sí se puede dictar (se mira de nuevo en el momento).
 */
export async function canTalkOrSayWhy(t: (key: string) => string, openVoiceSettings: () => void): Promise<boolean> {
  const a = await voiceInputAvailability().catch(() => null); // silencio-justificado: sin saberlo, el aviso de abajo sale igual
  if (a?.available) return true;
  Alert.alert(
    t("voiceInputAlert.unavailableTitle"),
    a?.reason === "onlineOnly" ? t("voiceInputAlert.onlineOnlyMessage") : t("voiceInputAlert.unavailableMessage"),
    [
      { text: t("common.close"), style: "cancel" },
      { text: t("voiceInputAlert.openVoiceSettings"), onPress: openVoiceSettings },
    ],
  );
  return false;
}
