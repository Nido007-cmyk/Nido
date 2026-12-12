/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría de la casa sobre la 0.1.146 (caza de la familia D-05): los
 * packs de guías titulan cada trozo «Guía — Apartado»
 * (scripts/build-knowledge-pack.mjs), y ese título se enseñaba tal cual en
 * las fuentes de una respuesta: un guion largo visible. El dato no se toca
 * (packSource.guideTitleOf y la recuperación lo leen con ese separador y
 * los packs van firmados); solo se cambia al pintarlo, con el punto medio
 * que la app ya usa como separador.
 */
export function displaySourceTitle(title: string): string {
  return title.replace(/\s+—\s+/g, " · ");
}
