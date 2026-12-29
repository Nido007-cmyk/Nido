/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * talkRoom.ts: sitio en la memoria para oír, traducir y hablar por turnos.
 *
 * El traductor usa tres modelos: el que oye, el que traduce y el que habla. En
 * un teléfono de 4 GB no caben a la vez, y el dictado de NIDO se apartaba por
 * falta de memoria con el del chat cargado. Aquí se turnan: si el de oír no
 * cabe, se descarga el del chat antes de escuchar, y vuelve para traducir.
 */
import { readRamSnapshot } from "../inference/ramBudget";
import { installedWhisper, whisperSlowIds } from "../voice/VoiceInput";
import { warmWhisperId, whisperToUse } from "../voice/whisperDictation";

export interface RoomEngine {
  isLoaded: boolean;
  isGenerating(): boolean;
  unload(): Promise<void>;
}

/**
 * Deja sitio para el dictado de NIDO si hace falta y se puede. true: descargó el
 * modelo que traduce. `quiet` le hace callar lo que esté escribiendo, y solo se
 * llama si de verdad hay que descargarlo.
 */
export async function makeRoomToListen(engine: RoomEngine, quiet?: () => Promise<void>): Promise<boolean> {
  if (!engine.isLoaded) return false;
  const installed = await installedWhisper();
  if (installed.length === 0) return false; // oye el reconocedor de Android: no gasta memoria de NIDO
  if (installed.some((m) => m.id === warmWhisperId())) return false; // ya está abierto de la frase anterior
  if (whisperToUse(installed, readRamSnapshot(), await whisperSlowIds())) return false;
  await quiet?.();
  if (engine.isGenerating()) return false;
  await engine.unload();
  return true;
}
