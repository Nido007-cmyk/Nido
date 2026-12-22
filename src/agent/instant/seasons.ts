/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * seasons.ts: cuándo empieza cada estación. Los instantes de equinoccios y
 * solsticios salen de la fórmula de Meeus (Astronomical Algorithms, cap. 27),
 * con error de menos de un minuto; las estaciones van al revés en el sur.
 */
import { away, DAY_MS, longDate, midnight } from "./calendar";
import { clockLabel } from "./clock";
import { tr, type InstantCtx, type Lang } from "./text";

const RAD = Math.PI / 180;
const BASE: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057],
  [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003],
  [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078],
  [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032],
];
const TERMS: ReadonlyArray<readonly [number, number, number]> = [
  [485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186], [182, 27.85, 445267.112], [156, 73.14, 45036.886], [136, 171.52, 22518.443],
  [77, 222.54, 65928.934], [74, 296.72, 3034.906], [70, 243.58, 9037.513], [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226],
  [45, 247.54, 29929.562], [44, 325.15, 31555.956], [29, 60.93, 4443.417], [18, 155.12, 67555.328], [17, 288.79, 4562.452], [16, 198.04, 62894.029],
  [14, 199.76, 31436.921], [12, 95.39, 14577.848], [12, 287.11, 31931.756], [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074],
];

/** Instante (ms, UTC) del equinoccio de marzo (0), solsticio de junio (1), equinoccio de septiembre (2) o solsticio de diciembre (3). */
export function turnOfSeason(year: number, which: 0 | 1 | 2 | 3): number {
  const y = (year - 2000) / 1000;
  const [a, b, c, d, e] = BASE[which];
  const j0 = a + y * (b + y * (c + y * (d + y * e)));
  const t = (j0 - 2451545) / 36525;
  const w = (35999.373 * t - 2.47) * RAD;
  const dl = 1 + 0.0334 * Math.cos(w) + 0.0007 * Math.cos(2 * w);
  const s = TERMS.reduce((sum, [A, B, C]) => sum + A * Math.cos((B + C * t) * RAD), 0);
  const jde = j0 + (0.00001 * s) / dl;
  return (jde - 2440587.5) * DAY_MS - 69_000;
}

type Season = "spring" | "summer" | "autumn" | "winter";
const WORDS: Record<string, Season> = {
  primavera: "spring", spring: "spring", verano: "summer", summer: "summer", verao: "summer", estate: "summer",
  otono: "autumn", autumn: "autumn", fall: "autumn", outono: "autumn", invierno: "winter", winter: "winter", inverno: "winter",
};
const NAME: Record<Season, Record<Lang, string>> = {
  spring: { es: "La primavera", en: "Spring", pt: "A primavera" },
  summer: { es: "El verano", en: "Summer", pt: "O verão" },
  autumn: { es: "El otoño", en: "Fall", pt: "O outono" },
  winter: { es: "El invierno", en: "Winter", pt: "O inverno" },
};
/** Países cuya mayor parte está al sur del ecuador. */
const SOUTH = new Set(["AR", "BO", "BR", "CL", "PE", "PY", "UY", "AU", "NZ", "ZA", "MZ", "AO"]);
const NORTH_ORDER: Season[] = ["spring", "summer", "autumn", "winter"];

export function seasonAnswer(word: string, ctx: InstantCtx, l: Lang, starts: boolean): string | null {
  const season = WORDS[word];
  if (!season) return null;
  const south = !!ctx.region && SOUTH.has(ctx.region);
  const i = NORTH_ORDER.indexOf(season);
  const which = ((south ? i + 2 : i) + (starts ? 0 : 1)) % 4;
  let at = 0;
  for (const y of [ctx.now.getFullYear(), ctx.now.getFullYear() + 1]) {
    at = turnOfSeason(y, which as 0 | 1 | 2 | 3);
    if (at >= midnight(ctx.now).getTime()) break;
  }
  const off = ctx.zone && ctx.offset ? ctx.offset(ctx.zone, at) : null;
  const local = new Date(at + (off ?? -new Date(at).getTimezoneOffset()) * 60_000);
  const day = new Date(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const clock = clockLabel(local.getUTCHours() * 60 + local.getUTCMinutes(), l);
  const n = NAME[season][l];
  return tr(
    l,
    `${n} ${starts ? "empieza" : "termina"} el ${longDate(day, l)} a las ${clock} (${away(day, ctx.now, l)}).${ctx.region ? "" : " Es para el hemisferio norte; en el sur va al revés."}`,
    `${n} ${starts ? "starts" : "ends"} on ${longDate(day, l)} at ${clock} (${away(day, ctx.now, l)}).${ctx.region ? "" : " That's for the northern hemisphere; in the south it's the other way round."}`,
    `${n} ${starts ? "começa" : "termina"} em ${longDate(day, l)} às ${clock} (${away(day, ctx.now, l)}).${ctx.region ? "" : " Isso é no hemisfério norte; no sul é o contrário."}`,
  );
}
