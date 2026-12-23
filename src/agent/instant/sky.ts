/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * sky.ts (respuestas al momento): salida y puesta del sol, y fases de la luna.
 *
 * Son cálculos astronómicos: no hace falta internet. El sol sigue las
 * ecuaciones de la calculadora solar de la NOAA; las fases, el capítulo 49
 * de «Astronomical Algorithms» de Jean Meeus, con sus términos principales.
 * sky.test.ts las compara con efemérides publicadas.
 */
import { DAY_MS, daysBetween, longDate, shortDate } from "./calendar";
import { away } from "./calendar";
import { clockText } from "./dates";
import { findPlace, placeOfZone, type Place } from "./places";
import { spanText } from "./zones";
import { tr, type InstantCtx, type Lang } from "./text";

const RAD = Math.PI / 180;

export interface SunDay {
  /** Minutos UTC desde la medianoche UTC del día pedido; null si ese día no sale o no se pone. */
  rise: number | null;
  set: number | null;
  /** Todo el día de luz o todo el día de noche. */
  polar?: "day" | "night";
}

/** Salida y puesta del sol de un día (fecha UTC) en un punto. Error habitual: menos de dos minutos. */
export function sunDay(y: number, m: number, d: number, lat: number, lon: number): SunDay {
  const calc = (guess: number, rising: boolean): number | null | "day" | "night" => {
    const jd = Date.UTC(y, m, d) / DAY_MS + 2440587.5 + guess / 1440;
    const t = (jd - 2451545) / 36525;
    const L0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
    const M = 357.52911 + t * (35999.05029 - 0.0001537 * t);
    const ecc = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
    const C = Math.sin(M * RAD) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * t) + Math.sin(3 * M * RAD) * 0.000289;
    const omega = 125.04 - 1934.136 * t;
    const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * RAD);
    const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
    const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
    const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) / RAD;
    const yy = Math.tan((eps / 2) * RAD) ** 2;
    const eq = 4 * (yy * Math.sin(2 * L0 * RAD) - 2 * ecc * Math.sin(M * RAD) + 4 * ecc * yy * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD) - 0.5 * yy * yy * Math.sin(4 * L0 * RAD) - 1.25 * ecc * ecc * Math.sin(2 * M * RAD)) / RAD;
    const cosH = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(decl * RAD)) - Math.tan(lat * RAD) * Math.tan(decl * RAD);
    if (cosH > 1) return "night";
    if (cosH < -1) return "day";
    const H = Math.acos(cosH) / RAD;
    return 720 - 4 * (lon + (rising ? H : -H)) - eq;
  };
  const twice = (rising: boolean) => {
    const a = calc(720 - 4 * lon, rising);
    return typeof a === "number" ? calc(a, rising) : a;
  };
  const r = twice(true);
  const s = twice(false);
  if (typeof r !== "number" || typeof s !== "number") return { rise: null, set: null, polar: (typeof r === "string" ? r : s) as "day" | "night" };
  return { rise: r, set: s };
}

function local(minUtc: number, offset: number): number {
  return ((Math.round(minUtc + offset) % 1440) + 1440) % 1440;
}

/** «¿A qué hora sale el sol?», aquí (la ciudad del huso del teléfono) o en otro sitio. */
export function sunAnswer(what: "rise" | "set" | "both", where: string | null, tomorrow: boolean, ctx: InstantCtx, l: Lang): string | null {
  if (!ctx.offset) return null;
  let p: Place | null;
  if (where) {
    p = findPlace(where);
    if (!p) return null;
  } else {
    p = ctx.zone ? placeOfZone(ctx.zone) : null;
    if (!p)
      return tr(
        l,
        "Dime una ciudad y te digo a qué hora sale y se pone el sol: «a qué hora sale el sol en Monterrey».",
        "Name a city and I'll tell you when the sun rises and sets: “what time is sunrise in Denver”.",
        "Diga uma cidade e eu digo a que horas o sol nasce e se põe: «a que horas o sol nasce em Recife».",
      );
  }
  const at = ctx.now.getTime() + (tomorrow ? DAY_MS : 0);
  const off = ctx.offset(p.zone, at);
  if (off === null) return null;
  const d = new Date(at + off * 60000);
  const s = sunDay(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), p.lat, p.lon);
  const name = p.name[l];
  const day = tomorrow ? tr(l, "mañana", "tomorrow", "amanhã") : tr(l, "hoy", "today", "hoje");
  if (s.polar) return s.polar === "day" ? tr(l, `En ${name} ${day} no se pone el sol.`, `The sun doesn't set in ${name} ${day}.`, `Em ${name} o sol não se põe ${day}.`) : tr(l, `En ${name} ${day} no sale el sol.`, `The sun doesn't rise in ${name} ${day}.`, `Em ${name} o sol não nasce ${day}.`);
  const rise = clockText(local(s.rise!, off), l);
  const set = clockText(local(s.set!, off), l);
  const light = Math.round(s.set! - s.rise!);
  const own = where ? "" : tr(l, ` Es la hora de ${name}, la ciudad de tu huso horario; si estás lejos, dime la tuya.`, ` That's for ${name}, the city of your time zone; if you're far from it, name yours.`, ` É a hora de ${name}, a cidade do seu fuso; se você está longe, diga a sua.`);
  const main =
    what === "set"
      ? tr(l, `En ${name} el sol se pone ${day} a las ${set} y sale a las ${rise}.`, `In ${name} the sun sets ${day} at ${set} and rises at ${rise}.`, `Em ${name} o sol se põe ${day} às ${set} e nasce às ${rise}.`)
      : tr(l, `En ${name} el sol sale ${day} a las ${rise} y se pone a las ${set}.`, `In ${name} the sun rises ${day} at ${rise} and sets at ${set}.`, `Em ${name} o sol nasce ${day} às ${rise} e se põe às ${set}.`);
  return `${main} ${tr(l, `Son ${spanText(light, l)} de luz.`, `That's ${spanText(light, l)} of daylight.`, `São ${spanText(light, l)} de luz.`)}${own}`;
}

// ───────────────────────── luna ─────────────────────────

/** Instante (ms, UTC) de una fase. k entero: luna nueva; +0,25 cuarto creciente; +0,5 llena; +0,75 cuarto menguante. */
export function phaseTime(k: number): number {
  const T = k / 1236.85;
  let jde = 2451550.09766 + 29.530588861 * k + T * T * (0.00015437 + T * (-0.00000015 + 0.00000000073 * T));
  const E = 1 - T * (0.002516 + 0.0000074 * T);
  const M = (2.5534 + 29.1053567 * k - T * T * 0.0000014) * RAD;
  const Mp = (201.5643 + 385.81693528 * k + T * T * (0.0107582 + 0.00001238 * T)) * RAD;
  const F = (160.7108 + 390.67050284 * k - T * T * (0.0016118 + 0.00000227 * T)) * RAD;
  const O = (124.7746 - 1.56375588 * k + T * T * 0.0020672) * RAD;
  const q = Math.round((((k % 1) + 1) % 1) * 4);
  const { sin, cos } = Math;
  if (q === 0 || q === 2) {
    const full = q === 2;
    const c = (n: number, f: number) => (full ? f : n);
    jde +=
      c(-0.4072, -0.40614) * sin(Mp) + c(0.17241, 0.17302) * E * sin(M) + c(0.01608, 0.01614) * sin(2 * Mp) + c(0.01039, 0.01043) * sin(2 * F) +
      c(0.00739, 0.00734) * E * sin(Mp - M) - c(0.00514, 0.00515) * E * sin(Mp + M) + c(0.00208, 0.00209) * E * E * sin(2 * M) - 0.00111 * sin(Mp - 2 * F) -
      0.00057 * sin(Mp + 2 * F) + 0.00056 * E * sin(2 * Mp + M) - 0.00042 * sin(3 * Mp) + 0.00042 * E * sin(M + 2 * F) + 0.00038 * E * sin(M - 2 * F) -
      0.00024 * E * sin(2 * Mp - M) - 0.00017 * sin(O) - 0.00007 * sin(Mp + 2 * M) + 0.00004 * sin(2 * Mp - 2 * F) + 0.00004 * sin(3 * M);
  } else {
    jde +=
      -0.62801 * sin(Mp) + 0.17172 * E * sin(M) - 0.01183 * E * sin(Mp + M) + 0.00862 * sin(2 * Mp) + 0.00804 * sin(2 * F) + 0.00454 * E * sin(Mp - M) +
      0.00204 * E * E * sin(2 * M) - 0.0018 * sin(Mp - 2 * F) - 0.0007 * sin(Mp + 2 * F) - 0.0004 * sin(3 * Mp) - 0.00034 * E * sin(2 * Mp - M) +
      0.00032 * E * sin(M + 2 * F) + 0.00032 * E * sin(M - 2 * F) - 0.00028 * E * E * sin(Mp + 2 * M) + 0.00027 * E * sin(2 * Mp + M) - 0.00017 * sin(O);
    const W = 0.00306 - 0.00038 * E * cos(M) + 0.00026 * cos(Mp) - 0.00002 * cos(Mp - M) + 0.00002 * cos(Mp + M) + 0.00002 * cos(2 * F);
    jde += q === 1 ? W : -W;
  }
  // De tiempo dinámico a UTC: unos 69 segundos en esta década.
  return (jde - 2440587.5) * DAY_MS - 69_000;
}

/** La primera fase de esa clase (0 nueva, 1 creciente, 2 llena, 3 menguante) desde un instante. */
export function nextPhase(q: 0 | 1 | 2 | 3, from: number): number {
  let k = Math.floor((from / DAY_MS + 2440587.5 - 2451550.1) / 29.530588861) - 1 + q / 4;
  while (phaseTime(k) < from) k++;
  return phaseTime(k);
}

/** Parte iluminada (0 a 1) y edad en días. */
export function moonNow(at: number): { lit: number; age: number; waxing: boolean } {
  const next = nextPhase(0, at);
  // La luna nueva anterior a la próxima.
  let k = Math.round((next / DAY_MS + 2440587.5 - 2451550.1) / 29.530588861) - 1;
  while (phaseTime(k + 1) <= at) k++;
  const prev = phaseTime(k);
  const age = (at - prev) / DAY_MS;
  const full = nextPhase(2, prev);
  const waxing = at < full;
  // Fase angular interpolada entre fases verdaderas: la luz va con el coseno.
  const f = waxing ? (0.5 * (at - prev)) / (full - prev) : 0.5 + (0.5 * (at - full)) / (phaseTime(k + 1) - full);
  return { lit: (1 - Math.cos(2 * Math.PI * f)) / 2, age, waxing };
}

const PHASE: Array<Record<Lang, string>> = [
  { es: "luna nueva", en: "new moon", pt: "lua nova" },
  { es: "cuarto creciente", en: "first quarter", pt: "quarto crescente" },
  { es: "luna llena", en: "full moon", pt: "lua cheia" },
  { es: "cuarto menguante", en: "last quarter", pt: "quarto minguante" },
];

function localDay(ms: number, ctx: InstantCtx): { day: Date; min: number } {
  const off = ctx.zone && ctx.offset ? ctx.offset(ctx.zone, ms) : null;
  const o = off ?? -new Date(ms).getTimezoneOffset();
  const d = new Date(ms + o * 60000);
  return { day: new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

/** «¿Hay luna llena hoy?»: sí, si la fase cae en el día de hoy; si no, cómo está y cuándo toca. */
export function moonIsAnswer(q: 0 | 1 | 2 | 3, ctx: InstantCtx, l: Lang): string {
  const today = daysBetween(localDay(nextPhase(q, ctx.now.getTime() - DAY_MS), ctx).day, ctx.now) === 0;
  return `${today ? tr(l, "Sí.", "Yes.", "Sim.") : tr(l, "No.", "No.", "Não.")} ${moonAnswer(ctx, l)}`;
}

/** «¿Qué fase de la luna hay hoy?» */
export function moonAnswer(ctx: InstantCtx, l: Lang): string {
  const t = ctx.now.getTime();
  const m = moonNow(t);
  const pct = Math.round(m.lit * 100);
  // El día de una fase exacta se llama por su nombre.
  let exact = -1;
  for (const q of [0, 1, 2, 3] as const) {
    const near = localDay(nextPhase(q, t - DAY_MS), ctx).day;
    if (daysBetween(near, ctx.now) === 0) exact = q;
  }
  const name =
    exact >= 0
      ? PHASE[exact][l]
      : m.lit > 0.95
        ? m.waxing ? tr(l, "luna casi llena, creciendo", "nearly full moon, waxing", "lua quase cheia, crescendo") : tr(l, "luna casi llena, menguando", "nearly full moon, waning", "lua quase cheia, minguando")
      : m.lit < 0.5
        ? m.waxing ? tr(l, "luna creciente", "waxing crescent", "lua crescente") : tr(l, "luna menguante", "waning crescent", "lua minguante")
        : m.waxing ? tr(l, "luna creciente, más de la mitad", "waxing gibbous", "lua crescente, mais da metade") : tr(l, "luna menguante, más de la mitad", "waning gibbous", "lua minguante, mais da metade");
  const f = localDay(nextPhase(2, t), ctx);
  const n = localDay(nextPhase(0, t), ctx);
  return tr(
    l,
    `Hoy hay ${name}: se ve iluminada al ${pct} %. La próxima luna llena es el ${longDate(f.day, l, false)} (${away(f.day, ctx.now, l)}) y la próxima luna nueva, el ${longDate(n.day, l, false)}.`,
    `Tonight it's a ${name}, ${pct}% lit. The next full moon is ${longDate(f.day, l, false)} (${away(f.day, ctx.now, l)}) and the next new moon is ${longDate(n.day, l, false)}.`,
    `Hoje é ${name}: ${pct}% iluminada. A próxima lua cheia é ${longDate(f.day, l, false)} (${away(f.day, ctx.now, l)}) e a próxima lua nova, ${longDate(n.day, l, false)}.`,
  );
}

/** «¿Cuándo es la próxima luna llena?» */
export function phaseAnswer(q: 0 | 1 | 2 | 3, ctx: InstantCtx, l: Lang): string {
  const first = nextPhase(q, ctx.now.getTime());
  const a = localDay(first, ctx);
  const b = localDay(nextPhase(q, first + DAY_MS), ctx);
  const name = PHASE[q][l];
  const fem = q === 0 || q === 2;
  return tr(
    l,
    `${fem ? "La próxima" : "El próximo"} ${name} es el ${longDate(a.day, l)} a las ${clockText(a.min, l)} (${away(a.day, ctx.now, l)}). ${fem ? "La siguiente" : "El siguiente"}, el ${shortDate(b.day, l)}.`,
    `The next ${name} is ${longDate(a.day, l)} at ${clockText(a.min, l)} (${away(a.day, ctx.now, l)}). The one after that is ${shortDate(b.day, l)}.`,
    `${fem ? "A próxima" : "O próximo"} ${name} é ${longDate(a.day, l)} às ${clockText(a.min, l)} (${away(a.day, ctx.now, l)}). ${fem ? "A seguinte" : "O seguinte"}, ${shortDate(b.day, l)}.`,
  );
}
