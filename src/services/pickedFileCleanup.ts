/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (MS3): el selector de archivos del sistema
 * (expo-document-picker con copyToCacheDirectory) deja una copia en claro
 * de cada archivo elegido en `<cache>/DocumentPicker/`. NIDO guarda lo
 * importado cifrado, pero esas copias (documentos personales, el archivo
 * que lee el asistente, packs, respaldos) se quedaban en la caché hasta
 * que Android la limpiara. Ahora cada flujo borra su copia al terminar y,
 * por si la app se cerró a medias, el arranque vacía la carpeta entera.
 */
import * as FileSystem from "expo-file-system/legacy";

export function pickerCacheDir(): string | null {
  const cache = FileSystem.cacheDirectory;
  return cache ? `${cache}DocumentPicker/` : null;
}

/** ¿Es una copia del selector (y no un archivo de NIDO o de otra app)? */
export function isPickerCopy(uri: string | null | undefined): uri is string {
  const dir = pickerCacheDir();
  return !!dir && typeof uri === "string" && uri.startsWith(dir) && !uri.includes("/../");
}

/** Borra las copias del selector indicadas. Nunca lanza. */
export async function discardPickedFiles(uris: ReadonlyArray<string | null | undefined>): Promise<void> {
  for (const uri of uris) {
    if (!isPickerCopy(uri)) continue;
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined); // silencio-justificado: limpieza de mejor esfuerzo; el arranque vuelve a barrer
  }
}

/** Vacía la carpeta entera del selector. Solo al arrancar, sin flujos en vuelo. */
export async function purgePickerCache(): Promise<void> {
  const dir = pickerCacheDir();
  if (!dir) return;
  await FileSystem.deleteAsync(dir, { idempotent: true }).catch(() => undefined); // silencio-justificado: limpieza de mejor esfuerzo
}
