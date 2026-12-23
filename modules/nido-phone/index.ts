/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que el teléfono sabe o puede hacer sin internet (husos horarios,
 * batería, abrir aplicaciones, alarma, linterna, volumen, Ajustes).
 *
 * El módulo se resuelve al usarlo. Sin la parte nativa (pruebas, o una app
 * vieja), cada función dice que no pudo: nunca lanza y nunca finge.
 */
import { requireOptionalNativeModule } from "expo-modules-core";

export interface PhoneFormat {
  clock24: boolean;
  zone: string;
  region: string;
  decimal: string;
}
export interface PhoneStatus {
  battery: number;
  charging: boolean;
  saver: boolean;
  chargeMs: number;
  free: number;
  total: number;
  brand: string;
  model: string;
  android: string;
}
export interface PhoneApp {
  label: string;
  id: string;
}
export type SettingsScreen =
  | "main" | "wifi" | "bluetooth" | "airplane" | "location" | "display" | "sound" | "battery" | "storage" | "dnd"
  | "hotspot" | "data" | "language" | "accessibility" | "apps" | "date" | "security" | "nfc";
export type MediaKey = "play" | "pause" | "next" | "previous" | "stop";

interface NidoPhoneNative {
  zoneOffset(id: string, at: number): number;
  format(): PhoneFormat;
  status(): PhoneStatus | null;
  apps(): Promise<PhoneApp[]>;
  openApp(id: string): Promise<boolean>;
  openCamera(): Promise<boolean>;
  openSettings(which: string): Promise<boolean>;
  setAlarm(hour: number, minute: number, days: number[], label: string): Promise<boolean>;
  showAlarms(): Promise<boolean>;
  torch(on: boolean): Promise<boolean>;
  volume(order: string): Promise<number>;
  media(key: string): Promise<boolean>;
}

/** PhoneCore.UNKNOWN: el huso no existe. */
const UNKNOWN = -100_000;

let cached: NidoPhoneNative | null | undefined;
function native(): NidoPhoneNative | null {
  if (cached === undefined) {
    try {
      cached = requireOptionalNativeModule<NidoPhoneNative>("NidoPhone");
    } catch {
      cached = null;
    }
  }
  return cached ?? null;
}

/** Minutos de un huso respecto a UTC en ese instante, o null si no se sabe. */
export function zoneOffset(id: string, at: number): number | null {
  try {
    const x = native()?.zoneOffset(id, at);
    return typeof x === "number" && x !== UNKNOWN ? x : null;
  } catch {
    return null;
  }
}

/** Cómo escribe el teléfono la hora y los números, su huso y su región; null si no se sabe. */
export function phoneFormat(): PhoneFormat | null {
  try {
    return native()?.format() ?? null;
  } catch {
    return null;
  }
}

export function phoneStatus(): PhoneStatus | null {
  try {
    return native()?.status() ?? null;
  } catch {
    return null;
  }
}

async function attempt<T>(run: (n: NidoPhoneNative) => Promise<T>, otherwise: T): Promise<T> {
  const n = native();
  if (!n) return otherwise;
  try {
    return await run(n);
  } catch {
    return otherwise;
  }
}

export const installedApps = (): Promise<PhoneApp[]> => attempt((n) => n.apps(), []);
export const openInstalledApp = (id: string): Promise<boolean> => attempt((n) => n.openApp(id), false);
export const openCamera = (): Promise<boolean> => attempt((n) => n.openCamera(), false);
export const openSettings = (which: SettingsScreen): Promise<boolean> => attempt((n) => n.openSettings(which), false);
/** `days`: 0 es domingo. Vacío, una sola vez. */
export const setClockAlarm = (hour: number, minute: number, days: number[], label: string): Promise<boolean> =>
  attempt((n) => n.setAlarm(hour, minute, days, label), false);
export const showClockAlarms = (): Promise<boolean> => attempt((n) => n.showAlarms(), false);
export const setTorch = (on: boolean): Promise<boolean> => attempt((n) => n.torch(on), false);
/** Cómo quedó el volumen (0 a 100), o -1 si no se pudo. */
export const setVolume = (order: "up" | "down" | "max" | "mute" | number): Promise<number> => attempt((n) => n.volume(String(order)), -1);
/** ¿Suena música después de pulsar la tecla? */
export const mediaKey = (key: MediaKey): Promise<boolean> => attempt((n) => n.media(key), false);
