/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * distance.ts: las distancias y los tiempos de viaje del mapa. En Estados
 * Unidos y el Reino Unido, en pies y millas (utils/phoneFormat.ts).
 */
import { formatDecimal, type DisplayLang } from "../utils/safeFormat";
import { usesMiles } from "../utils/phoneFormat";

export const M_PER_MILE = 1609.344;
export const M_PER_FOOT = 0.3048;
/** Hasta aquí en pies; de ahí en adelante, en décimas de milla. */
const FEET_UP_TO = 1000;

const near = (n: number, step: number) => Math.max(step, Math.round(n / step) * step);

export function formatDistance(meters: number, lang: DisplayLang): string {
  if (!Number.isFinite(meters)) return "?";
  if (usesMiles()) {
    const feet = meters / M_PER_FOOT;
    if (feet < FEET_UP_TO) return `${near(feet, feet < 100 ? 5 : 10)} ${lang === "es" ? "pies" : lang === "pt" ? "pés" : "ft"}`;
    const miles = meters / M_PER_MILE;
    return miles < 10 ? `${formatDecimal(miles, lang, 1)} mi` : `${Math.round(miles)} mi`;
  }
  if (meters < 1000) return `${Math.max(1, Math.round(meters / 5) * 5)} m`;
  if (meters < 10000) return `${formatDecimal(meters / 1000, lang, 1)} km`;
  return `${Math.round(meters / 1000)} km`;
}

/** Una altura o un radio de error: metros o pies enteros, sin saltar a kilómetros. */
export function formatShortLength(meters: number, lang: DisplayLang): string {
  if (!usesMiles()) return `${Math.round(meters)} m`;
  return `${Math.round(meters / M_PER_FOOT)} ${lang === "es" ? "pies" : lang === "pt" ? "pés" : "ft"}`;
}

type T = (k: string, o?: Record<string, unknown>) => string;

/** La distancia dicha en voz alta: «120 metros», «1.5 kilómetros», «300 pies», «media milla». */
export function spokenDistance(meters: number, lang: DisplayLang, t: T): string {
  if (usesMiles()) {
    const feet = meters / M_PER_FOOT;
    if (feet < FEET_UP_TO) return t("mapScreen.route.feet", { n: near(feet, feet < 100 ? 10 : 50) });
    const miles = Math.round((meters / M_PER_MILE) * 10) / 10;
    return miles === 1 ? t("mapScreen.route.mile") : t("mapScreen.route.miles", { n: formatDecimal(miles, lang, 1) });
  }
  if (meters < 1000) return t("mapScreen.route.meters", { n: meters < 100 ? near(meters, 5) : Math.round(meters / 10) * 10 });
  return t("mapScreen.route.km", { n: formatDecimal(meters / 1000, lang, 1) });
}

/** Lo que se tarda en llegar: «9 min», «1 h», «6 h 26 min». */
export function formatTravelTime(seconds: number, lang: DisplayLang): string {
  if (!Number.isFinite(seconds)) return "?";
  const all = Math.max(1, Math.round(seconds / 60));
  const [h, min] = [Math.floor(all / 60), all % 60];
  const hours = `${h} ${lang === "en" ? "hr" : "h"}`;
  return h === 0 ? `${min} min` : min === 0 ? hours : `${hours} ${min} min`;
}

export function formatSpeed(mps: number): string {
  return usesMiles() ? `${Math.round((mps * 3600) / M_PER_MILE)} mph` : `${Math.round(mps * 3.6)} km/h`;
}
