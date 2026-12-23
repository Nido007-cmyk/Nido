/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { requireOptionalNativeModule, type EventSubscription } from "expo-modules-core";

interface UsbImportNative {
  list(): Promise<Array<{ name: string; size: number }>>;
  read(name: string): Promise<string | null>;
  write(name: string, text: string): Promise<boolean>;
  take(name: string, destination: string, sha256: string): Promise<number>;
  remove(name: string): Promise<boolean>;
  addListener(event: "onBytes", listener: (e: { name: string; bytes: number }) => void): EventSubscription;
}

/** La carpeta a la que una computadora manda modelos y paquetes por el cable (UsbImportModule.kt). null en una compilación sin ella. */
export const usbFolder = requireOptionalNativeModule<UsbImportNative>("NidoUsbImport");
