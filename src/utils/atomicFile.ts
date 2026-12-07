/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * atomicFile.ts — frente B (estabilidad), 0.1.141.
 *
 * `writeAsStringAsync` de expo-file-system abre el fichero truncándolo
 * (FileOutputStream con append=false) y luego escribe. Si Android mata la
 * app entre las dos cosas —y el momento de más riesgo es justo al cargar
 * un modelo, cuando se escriben los registros del CrashGuard—, queda un
 * fichero vacío o a medias con el nombre bueno. Aquí se escribe un
 * temporal hermano (`<ruta>.tmp`) y se renombra encima: `moveAsync` usa
 * File.renameTo, que reemplaza el destino de una vez. Un corte deja el
 * fichero viejo o el nuevo, nunca uno roto.
 *
 * Es la misma forma que ya usaban settings.json, feature-flags.json y el
 * journal de instalación. Sin `moveAsync` (dobles de prueba antiguos) se
 * escribe en el sitio, como antes. Si el renombrado falla, el temporal se
 * barre y el error original sigue su camino.
 */
import * as FileSystem from "expo-file-system/legacy";

export async function writeFileAtomic(path: string, contents: string): Promise<void> {
  let move: typeof FileSystem.moveAsync | undefined;
  try {
    move = typeof FileSystem.moveAsync === "function" ? FileSystem.moveAsync : undefined;
  } catch {
    move = undefined;
  }
  if (!move) {
    await FileSystem.writeAsStringAsync(path, contents);
    return;
  }
  const tmp = `${path}.tmp`;
  await FileSystem.writeAsStringAsync(tmp, contents);
  try {
    await move({ from: tmp, to: path });
  } catch (err) {
    try {
      await FileSystem.deleteAsync(tmp, { idempotent: true });
    } catch {
      // Ni el barrido puede tapar el error de la escritura.
    }
    throw err;
  }
}
