/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que un paquete instalado dice de sí mismo: su licencia, a quién
 * acreditar, de dónde sale y cuándo se construyó. Lo escribe el
 * constructor en la tabla meta del propio paquete (license, licenseUrl,
 * attribution, source, builtAt); la ficha del catálogo solo trae el
 * nombre corto de la licencia. Aquí solo se limpia: nada se inventa y lo
 * que falta no se enseña.
 */
export interface PackLicence {
  license?: string;
  /** Solo una dirección https: es texto para copiar, la app no la abre. */
  licenseUrl?: string;
  attribution?: string;
  source?: string;
  /** Día de construcción, AAAA-MM-DD. */
  builtDay?: string;
}

export const PACK_LICENCE_KEYS = ["license", "licenseUrl", "attribution", "source", "builtAt"] as const;

/** Un texto de meta como mucho de este largo: más es un paquete raro, no una licencia. */
const MAX_FIELD = 2000;

function clean(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length === 0 || text.length > MAX_FIELD) return undefined;
  return text;
}

export function packLicenceFromMeta(rows: ReadonlyArray<{ key: string; value: unknown }>): PackLicence | null {
  const meta = new Map<string, unknown>();
  for (const r of rows) meta.set(r.key, r.value);
  const out: PackLicence = {};
  const license = clean(meta.get("license"));
  if (license) out.license = license;
  const url = clean(meta.get("licenseUrl"));
  if (url && /^https:\/\/[^\s/]+\.[^\s]+$/.test(url)) out.licenseUrl = url;
  const attribution = clean(meta.get("attribution"));
  if (attribution) out.attribution = attribution;
  const source = clean(meta.get("source"));
  if (source) out.source = source;
  const built = clean(meta.get("builtAt"));
  const day = built?.match(/^(\d{4}-\d{2}-\d{2})/)?.[1];
  if (day) out.builtDay = day;
  return Object.keys(out).length > 0 ? out : null;
}
