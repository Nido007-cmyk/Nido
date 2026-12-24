/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import type { VoiceUsed } from "./tts";

/**
 * 0.1.151 (pasada del dueño): con la voz NIDO (Kokoro) instalada, si una
 * lectura sonaba con la voz del sistema no había forma de saber por qué, y
 * parecía que Kokoro no hacía nada. Al tocar «Escuchar», el chat dice una
 * vez por motivo y por sesión por qué sonó la voz del sistema. Sin la voz
 * NIDO instalada (o sin módulo nativo), no hay nada que explicar: silencio.
 */
export type VoiceNoticeKey = "noMemory" | "suspended" | "failed" | "noVoice" | "unreadable" | "otherScript" | "noSystemVoice";

export function voiceNoticeKey(v: VoiceUsed): VoiceNoticeKey | null {
  if (v.engine !== "system" || !v.reason) return null;
  switch (v.reason) {
    case "no-system-voice":
      // Pruebas de tableta (2026-12-24): el teléfono no tiene motor de
      // voz listo. Se avisa también sin la voz NIDO instalada: si no,
      // «Escuchar» se queda callado sin explicación.
      return "noSystemVoice";
    case "other-script":
      // V-12: una escritura que la voz NIDO no lee (árabe, hebreo…).
      // Se avisa también sin la voz NIDO instalada: la voz del sistema
      // puede no tener ese idioma y quedarse callada.
      return "otherScript";
    case "no-memory":
      return "noMemory";
    case "suspended":
      return "suspended";
    case "no-voice":
      return "noVoice";
    case "nothing-to-say":
      // V-12: la voz NIDO no pudo fonemizar el texto (un idioma
      // que no trae, por ejemplo): antes la lectura caía a la voz
      // del sistema sin decir nada.
      return "unreadable";
    case "load-failed":
    case "untrusted":
    case "speak-failed":
    case "kokoro-error":
    case "unloaded":
      return "failed";
    default:
      return null;
  }
}

const shown = new Set<VoiceNoticeKey>();

/** La clave a mostrar ahora, o null si no toca o ya se mostró en esta sesión. */
export function takeVoiceNotice(v: VoiceUsed): VoiceNoticeKey | null {
  const key = voiceNoticeKey(v);
  if (!key || shown.has(key)) return null;
  shown.add(key);
  return key;
}

/** Solo pruebas. */
export function _resetVoiceNotices(): void {
  shown.clear();
}
