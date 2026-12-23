/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** testkit.ts: un teléfono de mentira para las pruebas de las respuestas al momento. */
import type { InstantCtx, Lang } from "./text";

/** Los husos de Node. En el teléfono los da Android (nido-phone): Hermes no los trae. */
export function nodeOffset(zone: string, at: number): number | null {
  try {
    const parts: Record<string, number> = {};
    const f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    for (const p of f.formatToParts(new Date(at))) parts[p.type] = Number(p.value);
    return Math.round((Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - Math.floor(at / 1000) * 1000) / 60_000);
  } catch {
    return null;
  }
}

/** Martes 22 de diciembre de 2026, 6:10 de la mañana, en la zona en que corra la prueba. */
export const TEST_NOW = new Date(2026, 11, 22, 6, 10);

export function phone(uiLang: Lang, over: Partial<InstantCtx> = {}): InstantCtx {
  return { now: TEST_NOW, uiLang, region: "MX", zone: Intl.DateTimeFormat().resolvedOptions().timeZone, offset: nodeOffset, random: () => 0.42, ...over };
}
