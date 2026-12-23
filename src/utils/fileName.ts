/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Solo el nombre de un archivo, para enseñarlo: la ruta de dentro de Android no le dice nada a nadie. */
export function fileNameOf(path: string): string {
  const name = path.split(/[?#]/)[0].split("/").filter(Boolean).pop() ?? path;
  try {
    return decodeURIComponent(name).split(/[/:]/).pop() || name;
  } catch {
    return name;
  }
}
