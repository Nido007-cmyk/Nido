/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El nombre de un paquete, un mapa o una voz del catálogo, en el idioma de la
 * app. El manifiesto firmado los lleva en inglés («Standard knowledge base
 * (+1,000 topics)», «Tucson (offline map)») y así salían en español y en
 * portugués (tablet emulada, 2026-12-22). Los modelos de chat conservan el suyo.
 */
type T = (key: string, options: { defaultValue: string }) => unknown;

export function catalogName(t: unknown, item: { id: string; label?: string }): string {
  const fallback = item.label ?? item.id;
  // La variante «-e5» trae lo mismo para el buscador multilingüe: mismo nombre.
  const key = item.id.replace(/-e5$/, "").replace(/\./g, "_");
  const name = (t as T)(`catalogNames.${key}`, { defaultValue: fallback });
  return typeof name === "string" && !name.startsWith("catalogNames.") ? name : fallback;
}
