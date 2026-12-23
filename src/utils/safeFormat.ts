/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Dates and numbers for display WITHOUT Intl (final audit, 0.1.16).
 *
 * CRASH-2026-10-10 (src/agent/loop/reminderFormat.ts): on Hermes for
 * Android, Date/Number toLocale*String go through the Java Intl
 * implementation (JNI); a failure there isn't a JS error that can be
 * caught, it kills the process. That crash was fixed for reminders, but a
 * dozen screens still called toLocaleString(). These helpers use only Date
 * getters and plain string work: same output on every phone, testable.
 */

import { clockLabel, decimalComma } from "./phoneFormat";

export type DisplayLang = "es" | "en" | "pt";

export function displayLang(tag: string | null | undefined): DisplayLang {
  const l = (tag ?? "").toLowerCase();
  if (l.startsWith("en")) return "en";
  if (l.startsWith("pt")) return "pt";
  return "es";
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "14:05" or "2:05 p. m." / "2:05 PM": whatever the phone's own clock uses. */
export function formatClock(d: Date, lang: DisplayLang): string {
  if (Number.isNaN(d.getTime())) return "";
  return clockLabel(d.getHours() * 60 + d.getMinutes(), lang);
}

/** "12/10/2026" (es/pt, day first) / "10/12/2026" (en), local date. */
export function formatShortDate(d: Date, lang: DisplayLang): string {
  if (Number.isNaN(d.getTime())) return "";
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  return lang === "en" ? `${month}/${day}/${d.getFullYear()}` : `${day}/${month}/${d.getFullYear()}`;
}

/** "12/10/2026 14:05" / "10/12/2026 2:05 PM". Accepts ms, ISO string or Date. */
export function formatDateTime(value: number | string | Date, lang: DisplayLang): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${formatShortDate(d, lang)} ${formatClock(d, lang)}`;
}

/** Integer with thousands separators: "1.300" or "1,300", as written in the phone's country. */
export function formatInt(n: number, lang: DisplayLang): string {
  if (!Number.isFinite(n)) return String(n);
  const sign = n < 0 ? "-" : "";
  const digits = String(Math.trunc(Math.abs(n)));
  const sep = decimalComma(lang) ? "." : ",";
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/** Up to `decimals` decimals, trailing zeros removed: "1.234,5" or "1,234.5", as in the phone's country. */
export function formatDecimal(n: number, lang: DisplayLang, decimals = 4): string {
  if (!Number.isFinite(n)) return String(n);
  // Solo se quitan ceros de la parte decimal: con 0 decimales, «100» no
  // puede perder sus ceros (antes salía «1»). Auditoría 2026-12-15.
  const raw = Math.abs(n).toFixed(decimals);
  const fixed = raw.includes(".") ? raw.replace(/\.?0+$/, "") : raw;
  const [int, frac] = fixed.split(".");
  const sign = n < 0 && Number(fixed) !== 0 ? "-" : "";
  const intPart = formatInt(Number(int), lang);
  if (!frac) return sign + intPart;
  return `${sign}${intPart}${decimalComma(lang) ? "," : "."}${frac}`;
}

/**
 * Auditoría 2026-12-15 (MA13): tamaños en pantalla con la coma decimal del
 * idioma y siempre la misma unidad. Antes cada pantalla tenía su versión con
 * punto fijo, y unas decían GiB y otras GB para la misma cuenta. Se divide
 * por 1024, así que la etiqueta honesta es la binaria (KiB, MiB, GiB), como
 * ya decidió L-32 para el catálogo; ahora vale en toda la app.
 * MiB con decimal solo por debajo de 100; GiB con `decimals`.
 */
export function formatBytes(bytes: number, lang: DisplayLang, decimals = 1): string {
  const n = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const KiB = 1024;
  const MiB = KiB * 1024;
  const GiB = MiB * 1024;
  if (n >= GiB) return `${formatDecimal(n / GiB, lang, decimals)} GiB`;
  if (n >= MiB) return `${formatDecimal(n / MiB, lang, n >= 100 * MiB ? 0 : 1)} MiB`;
  if (n >= KiB) return `${formatDecimal(n / KiB, lang, 0)} KiB`;
  return `${formatInt(n, lang)} B`;
}

/** Gibibytes con `decimals` decimales: «7,5 GiB». */
export function formatGiB(bytes: number, lang: DisplayLang, decimals = 1): string {
  const n = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  return `${formatDecimal(n / (1024 * 1024 * 1024), lang, decimals)} GiB`;
}

/** "850 ms" / "1,2 s" (es/pt) / "1.2 s" (en). */
export function formatDurationMs(ms: number, lang: DisplayLang, decimals = 1): string {
  if (!Number.isFinite(ms)) return "";
  if (Math.abs(ms) < 1000) return `${formatInt(Math.round(ms), lang)} ms`;
  return `${formatDecimal(ms / 1000, lang, decimals)} s`;
}
