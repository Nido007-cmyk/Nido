/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { requireOptionalNativeModule, type EventSubscription } from "expo-modules-core";

export interface Hotspot {
  name: string;
  /** Vacía si la red no pide clave. */
  password: string;
  address: string;
}

interface HandoffNative {
  /** Lo que ocupa la app; 0 si está instalada por partes y no se puede pasar. */
  appSize(): number;
  /** Falla con el código unsupported, permission, location-off, busy o failed. */
  openHotspot(): Promise<Hotspot>;
  wifiAddress(): Promise<string | null>;
  serve(address: string, pages: Record<string, string>, index: string, files: Record<string, string>, appName: string | null): Promise<number>;
  stop(): Promise<void>;
  /** Falla con no-wifi o not-found. */
  find(address: string | null): Promise<{ address: string; port: number; index: string }>;
  /** Falla con stopped o cut; lo que llegó se queda para seguir desde ahí. */
  receive(address: string, port: number, name: string, size: number, folder: string): Promise<boolean>;
  stopReceiving(): void;
  addListener(event: "onSent" | "onReceived", listener: (e: { name: string; bytes: number }) => void): EventSubscription;
  addListener(event: "onStopped", listener: () => void): EventSubscription;
}

/** Pasar NIDO a otro teléfono (HandoffModule.kt). null en una compilación sin ello. */
export const handoffNative = requireOptionalNativeModule<HandoffNative>("NidoHandoff");
