/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * phoneFormat.ts: cómo escribe este teléfono las horas, los números y las
 * distancias. Lo dice Android (nido-phone.phoneFormat) al arrancar y al
 * volver a la app; mientras no se sepa, vale lo de siempre por idioma.
 *
 * Por qué (tablet emulada, 2026-12-22): la barra del teléfono decía «5:07
 * p. m.» y NIDO «17:07»; en México se escribe «2.5 km» y NIDO ponía «2,5 km»;
 * y en Estados Unidos las distancias van en millas.
 */
export type FormatLang = "es" | "en" | "pt";

/** Países donde el decimal es coma (CLDR). En los demás de habla hispana es punto. */
export const COMMA_REGIONS: ReadonlySet<string> = new Set([
  "ES", "AR", "BO", "CL", "CO", "CR", "EC", "GQ", "PY", "UY", "VE",
  "BR", "PT", "AO", "MZ", "CV", "GW", "ST", "TL",
  "FR", "DE", "IT", "NL", "BE", "AT", "PL", "RU", "UA", "SE", "NO", "DK", "FI", "GR", "TR", "RO", "CZ", "HU",
]);
/** Países cuyas carreteras están en millas. */
const MILE_REGIONS: ReadonlySet<string> = new Set(["US", "GB", "LR", "MM", "PR"]);

export interface PhoneFormatInfo {
  region: string | null;
  clock24: boolean | null;
}

let current: PhoneFormatInfo = { region: null, clock24: null };

export function setPhoneFormat(next: Partial<PhoneFormatInfo> | null): void {
  current = { region: next?.region?.toUpperCase() || null, clock24: next?.clock24 ?? null };
}

export function phoneRegion(): string | null {
  return current.region;
}

/** ¿Horas de 0 a 23? Lo que tenga puesto el teléfono. */
export function uses24(lang: FormatLang): boolean {
  return current.clock24 ?? lang !== "en";
}

/** ¿Coma decimal? En inglés, punto siempre: es como se lee el texto que la rodea. */
export function decimalComma(lang: FormatLang): boolean {
  if (lang === "en") return false;
  return current.region ? COMMA_REGIONS.has(current.region) : true;
}

export function usesMiles(): boolean {
  return current.region !== null && MILE_REGIONS.has(current.region);
}

/** Minutos desde medianoche → «17:07», «5:07 p. m.», «5:07 PM». */
export function clockLabel(minutes: number, lang: FormatLang): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  if (uses24(lang)) return `${h}:${mm}`;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  if (lang === "es") return `${h12}:${mm} ${h < 12 ? "a. m." : "p. m."}`;
  return `${h12}:${mm} ${h < 12 ? "AM" : "PM"}`;
}
