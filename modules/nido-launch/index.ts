/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { requireNativeModule, type EventSubscription } from "expo-modules-core";

export interface NidoLaunchNative {
  /** Acción pendiente ({action, text?}) y la borra; null si no hay. */
  getPendingAction(): { action: string; text?: string } | null;
  /** Si lo pendiente es la emergencia, la recoge y dice true. */
  takeEmergency(): boolean;
  /** Copia a la caché lo que otra app compartió (fotos y PDF) y lo suelta. */
  takeSharedFiles(): Promise<{ files: Array<{ uri: string; name: string; mime: string }>; failed: number }>;
  /** ¿Es NIDO el asistente del teléfono? null: Android no deja saberlo. */
  isAssistant(): boolean | null;
  /** La pantalla de Android donde se elige el asistente. */
  openAssistantSettings(): void;
  canPinWidget(): boolean;
  /** Pide a la pantalla de inicio que ofrezca el widget; false si no quiso. */
  pinWidget(): boolean;
  /** Cierra NIDO del todo y lo abre de nuevo; false si no se pudo. */
  restart(): boolean;
  /** Atajos del icono con etiquetas ya traducidas. */
  setShortcuts(items: Array<{ id: string; label: string }>): boolean;
  addListener(event: "onLaunchAction", listener: () => void): EventSubscription;
}

const NidoLaunch = requireNativeModule<NidoLaunchNative>("NidoLaunch");
export default NidoLaunch;
