/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.150 (foto del dueño, pantalla de mapas): la descripción de un modelo,
 * pack o mapa del catálogo, en el idioma de la app y sin su nota de tamaño.
 *
 * - Idioma: el mapa y el asistente de inicio mostraban `item.description`,
 *   el texto en inglés del manifiesto, también con la app en español o
 *   portugués. La traducción vive en `catalogDescriptions.<id>` (la misma
 *   que ya usaba la tarjeta del catálogo); sin traducción, el del manifiesto.
 * - Tamaño: las descripciones llevan un tamaño aproximado en MB/GB
 *   decimales («~237MB»), mientras el botón de al lado muestra el tamaño
 *   exacto del archivo en MiB/GiB («226 MiB»). Dos cifras distintas para el
 *   mismo archivo parecen un error. Cada pantalla que muestra una
 *   descripción ya muestra el tamaño exacto, así que la nota se quita.
 */
import type { TFunction } from "i18next";

type T = TFunction | ((key: string, options?: { defaultValue?: string }) => string);

const SIZE_NOTE = String.raw`~\s?\d+(?:[.,]\d+)?\s?(?:KB|MB|GB|KiB|MiB|GiB)`;
// «(~2.4GB)» o «(~1,87 MB de descarga extra)» dentro de una frase, con el
// espacio que la precede.
const PAREN_NOTE = new RegExp(String.raw`\s*\(${SIZE_NOTE}[^)]*\)`, "g");
// «~237MB.» como última frase.
const TAIL_NOTE = new RegExp(String.raw`\s*${SIZE_NOTE}\.?\s*$`);

export function withoutSizeNote(text: string): string {
  const cleaned = text.replace(PAREN_NOTE, "").replace(TAIL_NOTE, "").trim();
  return cleaned.length > 0 ? cleaned : text.trim();
}

export function catalogDescription(t: T, item: { id: string; description?: string }): string {
  const fallback = item.description ?? "";
  const text = (t as (key: string, options: { defaultValue: string }) => unknown)(
    `catalogDescriptions.${item.id.replace(/\./g, "_")}`,
    { defaultValue: fallback }
  );
  return withoutSizeNote(typeof text === "string" ? text : fallback);
}
