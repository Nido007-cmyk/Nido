/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * clock.ts: horas y duraciones dichas en una frase. Si van en 12 o en 24
 * horas lo decide el teléfono (utils/phoneFormat.ts).
 */
import { type FormatLang } from "../../utils/phoneFormat";
export { clockLabel } from "../../utils/phoneFormat";
export type ClockLang = FormatLang;

/**
 * Con el reloj de 12 horas la una es singular: «es la 1:05 p. m.», «a la
 * 1:00 p. m.», «à 1:00 PM»; y el punto de «p. m.» ya cierra la frase. Se
 * corrige sobre el texto ya compuesto, así que vale para todas las frases
 * que llevan una hora dentro.
 */
export function singularOne(text: string): string {
  return text
    .replace(/([ap]\.\sm\.)\./gu, "$1")
    .replace(/(?<!\p{L})(a|para|de|desde|hasta)\s+las\s+(?=1:\d{2}\s[ap]\.\sm\.)/giu, "$1 la ")
    .replace(/(?<!\p{L})son\s+las\s+(?=1:\d{2}\s[ap]\.\sm\.)/giu, (m) => (m[0] === "S" ? "Es la " : "es la "))
    .replace(/(?<!\p{L})às\s+(?=1:\d{2}\s[AP]M)/giu, "à ")
    .replace(/(?<!\p{L})São\s+(?=1:\d{2}\s[AP]M)/gu, "É ")
    .replace(/(?<!\p{L})são\s+(?=1:\d{2}\s[AP]M)/gu, "é ");
}

/** «2 minutos», «1 hora y 30 minutos», «45 segundos». */
export function durationLabel(ms: number, lang: ClockLang): string {
  const total = Math.max(1, Math.round(ms / 1000));
  const parts: Array<[number, string, string, string]> = [
    [Math.floor(total / 3600), "hora", "hour", "hora"],
    [Math.floor((total % 3600) / 60), "minuto", "minute", "minuto"],
    [total % 60, "segundo", "second", "segundo"],
  ];
  const said = parts.filter(([n]) => n > 0).map(([n, es, en, pt]) => `${n} ${lang === "en" ? en : lang === "pt" ? pt : es}${n === 1 ? "" : "s"}`);
  const and = lang === "en" ? " and " : lang === "pt" ? " e " : " y ";
  return said.length < 2 ? said.join("") : `${said.slice(0, -1).join(", ")}${and}${said[said.length - 1]}`;
}
