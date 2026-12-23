/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * La promoción de un fichero YA VERIFICADO a su ruta final sin
 * perder nunca el que había (revisión senior, 2026-12-08).
 *
 * Hasta aquí la promoción era «borrar destino, renombrar staging»:
 * si el renombrado fallaba (disco lleno, el sistema matando la app
 * entre las dos llamadas), el pack anterior ya no existía. Para un
 * pack desactualizado eso podía ser la única copia de los números de
 * emergencia sin conexión. Ahora el anterior se aparta junto al
 * destino (`<destino>.previous`), el nuevo entra, y solo entonces se
 * borra el apartado. Si el nuevo no entra, el apartado vuelve a su
 * sitio; si el proceso muere en medio, la reconciliación del
 * arranque lo devuelve: por activo del catálogo
 * (restoreAsideIfOrphaned) y, para los paquetes importados a mano,
 * por barrido de la carpeta de paquetes (restoreOrphanedAsidesIn).
 *
 * Código propio. La idea de «el nuevo se coloca al lado y solo
 * sustituye al viejo tras comprobarse» está en la cola de adopción
 * (BOAR 2.2.0); la verificación ya era de NIDO, aquí se cierra el
 * hueco de la sustitución.
 */
import * as FileSystem from "expo-file-system/legacy";

/** Dónde espera el anterior mientras entra el nuevo. */
export function asidePathFor(destPath: string): string {
  return `${destPath}.previous`;
}

async function exists(path: string): Promise<boolean> {
  const info = await FileSystem.getInfoAsync(path).catch(() => null);
  return !!info?.exists && !info.isDirectory;
}

/**
 * Coloca `verifiedPath` en `destPath`. El llamador garantiza que
 * `verifiedPath` ya pasó su verificación. Lanza si el nuevo no pudo
 * entrar, y en ese caso el anterior (si lo había) sigue en `destPath`.
 */
export async function promoteVerified(verifiedPath: string, destPath: string): Promise<void> {
  const aside = asidePathFor(destPath);
  await FileSystem.deleteAsync(aside, { idempotent: true }).catch(() => {});
  const hadPrevious = await exists(destPath);
  if (hadPrevious) {
    await FileSystem.moveAsync({ from: destPath, to: aside });
  }
  try {
    await FileSystem.moveAsync({ from: verifiedPath, to: destPath });
  } catch (err) {
    if (hadPrevious) {
      // El nuevo no entró: el anterior vuelve. Si quedó algo a medias
      // en el destino, se quita primero para que el renombrado no falle.
      await FileSystem.deleteAsync(destPath, { idempotent: true }).catch(() => {});
      await FileSystem.moveAsync({ from: aside, to: destPath }).catch(() => {});
    }
    throw err;
  }
  await FileSystem.deleteAsync(aside, { idempotent: true }).catch(() => {});
}

/**
 * Arranque, para una carpeta entera: devuelve a su sitio cada
 * `<fichero>.previous` huérfano que encuentre. Es la vía de los
 * paquetes importados a mano (packImporter), que no están en el
 * catálogo y por eso no los recorre la reconciliación por activo de
 * modelTrust (verificación de la casa del PR #487). Devuelve los
 * destinos restaurados. Una carpeta que no existe no es un error.
 */
export async function restoreOrphanedAsidesIn(dirUri: string): Promise<string[]> {
  const dir = dirUri.endsWith("/") ? dirUri : `${dirUri}/`;
  const names = await FileSystem.readDirectoryAsync(dir).catch(() => [] as string[]);
  const restored: string[] = [];
  for (const name of names) {
    if (!name.endsWith(".previous")) continue;
    const dest = `${dir}${name.slice(0, -".previous".length)}`;
    if (await restoreAsideIfOrphaned(dest).catch(() => false)) restored.push(dest);
  }
  return restored;
}

/**
 * Arranque: si el proceso murió entre apartar el anterior y colocar
 * el nuevo, el destino falta y el apartado existe → el apartado
 * vuelve. Si el destino existe, el apartado sobra y se borra.
 * Devuelve true si restauró algo.
 */
export async function restoreAsideIfOrphaned(destPath: string): Promise<boolean> {
  const aside = asidePathFor(destPath);
  if (!(await exists(aside))) return false;
  if (await exists(destPath)) {
    await FileSystem.deleteAsync(aside, { idempotent: true }).catch(() => {});
    return false;
  }
  await FileSystem.moveAsync({ from: aside, to: destPath });
  return true;
}
