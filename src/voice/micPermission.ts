/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * micPermission.ts: el permiso de micrófono, pedido antes de escuchar.
 *
 * Lo pedía cada parte nativa al empezar a grabar. Ese diálogo es otra
 * actividad de Android: NIDO pasa a segundo plano y App.tsx lo cerraba con
 * llave, así que la primera vez que alguien dictaba acababa en la pantalla de
 * bloqueo (tablet emulada, 2026-12-21). Pedirlo aquí lo marca como un viaje
 * de ida y vuelta (src/utils/systemDialogs.ts).
 */
import { PermissionsAndroid, Platform } from "react-native";
import { askPermissions } from "../utils/systemDialogs";

/** V-8: «never» es el never_ask_again de Android: el diálogo ya no sale y solo los Ajustes lo arreglan. */
export type MicPermission = "granted" | "denied" | "never";

export async function ensureMicPermission(): Promise<MicPermission> {
  if (Platform.OS !== "android") return "granted";
  const MIC = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
  try {
    if (await PermissionsAndroid.check(MIC)) return "granted";
    const r = (await askPermissions([MIC]))[MIC];
    if (r === "granted") return "granted";
    return r === "never_ask_again" ? "never" : "denied";
  } catch (e) {
    console.warn(`[voice] no se pudo pedir el permiso de micrófono: ${e instanceof Error ? e.message : String(e)}`);
    return "denied";
  }
}
