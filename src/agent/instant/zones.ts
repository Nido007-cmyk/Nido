/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * zones.ts (respuestas al momento): qué hora es en otro sitio y cuántas
 * horas hay entre dos.
 *
 * Hasta la 0.1.156 NIDO contestaba «sin conexión solo sé la hora de aquí».
 * No es verdad: Android trae las reglas de todos los husos del mundo.
 */
import { DAYS, joinAnd, nMinutes } from "./calendar";
import { clockText } from "./dates";
import { findMany, findPlace, type Place } from "./places";
import { tr, type InstantCtx, type Lang } from "./text";

/** El reloj de ese huso ahora: minutos del día, día de la semana y diferencia de día con el de aquí. */
function clockAt(zone: string, ctx: InstantCtx, here: number): { min: number; dow: number; dayShift: number; diff: number } | null {
  const off = ctx.offset?.(zone, ctx.now.getTime());
  if (off === null || off === undefined) return null;
  const d = new Date(ctx.now.getTime() + off * 60000);
  const h = new Date(ctx.now.getTime() + here * 60000);
  const dayShift = Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(h.getUTCFullYear(), h.getUTCMonth(), h.getUTCDate())) / 86_400_000);
  return { min: d.getUTCHours() * 60 + d.getUTCMinutes(), dow: d.getUTCDay(), dayShift, diff: off - here };
}

/** «7 horas», «5 horas y media», «45 minutos». */
export function spanText(min: number, l: Lang): string {
  const n = Math.abs(min);
  const h = Math.floor(n / 60);
  const m = n % 60;
  const hh = tr(l, `${h} hora${h === 1 ? "" : "s"}`, `${h} hour${h === 1 ? "" : "s"}`, `${h} hora${h === 1 ? "" : "s"}`);
  if (!m) return hh;
  if (!h) return nMinutes(m, l);
  if (m === 30) return tr(l, `${hh} y media`, `${h} and a half hours`, `${hh} e meia`);
  return joinAnd([hh, nMinutes(m, l)], l);
}

function nowThere(p: Place, ctx: InstantCtx, l: Lang, here: number): string | null {
  const c = clockAt(p.zone, ctx, here);
  if (!c) return null;
  const at = clockText(c.min, l);
  const one = Math.floor(c.min / 60) % 24 === 1 || (clockText(c.min, l).startsWith("1:"));
  const dayTxt =
    c.dayShift === 0
      ? ""
      : c.dayShift > 0
        ? tr(l, ` de mañana, ${DAYS.es[c.dow]}`, ` tomorrow, ${DAYS.en[c.dow]}`, ` de amanhã, ${DAYS.pt[c.dow]}`)
        : tr(l, ` de ayer, ${DAYS.es[c.dow]}`, ` yesterday, ${DAYS.en[c.dow]}`, ` de ontem, ${DAYS.pt[c.dow]}`);
  const rel =
    c.diff === 0
      ? tr(l, "la misma hora que aquí", "the same time as here", "a mesma hora que aqui")
      : c.diff > 0
        ? tr(l, `${spanText(c.diff, l)} más que aquí`, `${spanText(c.diff, l)} ahead of you`, `${spanText(c.diff, l)} a mais que aqui`)
        : tr(l, `${spanText(c.diff, l)} menos que aquí`, `${spanText(c.diff, l)} behind you`, `${spanText(c.diff, l)} a menos que aqui`);
  return tr(l, `En ${p.name.es} ${one ? "es la" : "son las"} ${at}${dayTxt}: ${rel}.`, `It's ${at}${dayTxt} in ${p.name.en}: ${rel}.`, `Em ${p.name.pt} ${one ? "é" : "são"} ${at}${dayTxt}: ${rel}.`);
}

function hereOffset(ctx: InstantCtx): number {
  const z = ctx.zone && ctx.offset ? ctx.offset(ctx.zone, ctx.now.getTime()) : null;
  return z ?? -ctx.now.getTimezoneOffset();
}

/** «¿Qué hora es en Tokio?», o null si no se conoce el sitio o el teléfono no da los husos. */
export function timeInPlace(raw: string, ctx: InstantCtx, l: Lang): string | null {
  if (!ctx.offset) return null;
  const here = hereOffset(ctx);
  const many = findMany(raw);
  if (many) {
    const parts = many.places
      .map((p) => {
        const c = clockAt(p.zone, ctx, here);
        return c ? `${p.name[l]}, ${clockText(c.min, l)}${c.dayShift > 0 ? tr(l, " (mañana)", " (tomorrow)", " (amanhã)") : c.dayShift < 0 ? tr(l, " (ayer)", " (yesterday)", " (ontem)") : ""}` : null;
      })
      .filter((x): x is string => x !== null);
    if (!parts.length) return null;
    if (parts.length === 1) return tr(l, `En ${parts[0]}. ${many.name.es} tiene varios husos: dime una ciudad y te doy la suya.`, `In ${parts[0]}. ${many.name.en} has several time zones: name a city and I'll give you its time.`, `Em ${parts[0]}. ${many.name.pt} tem vários fusos: diga uma cidade e dou a hora dela.`);
    return tr(l, `${many.name.es} tiene varios husos. Ahora mismo:\n• ${parts.join("\n• ")}`, `${many.name.en.replace(/^the /, "The ")} has several time zones. Right now:\n• ${parts.join("\n• ")}`, `${many.name.pt} tem vários fusos. Agora:\n• ${parts.join("\n• ")}`);
  }
  const p = findPlace(raw);
  return p ? nowThere(p, ctx, l, here) : null;
}

const HERE = /^(?:aqui|aca|here|donde estoy|mi ciudad|esta ciudad)$/;

/** «¿Qué diferencia de hora hay entre México y España?» */
export function timeDifference(a: string, b: string, ctx: InstantCtx, l: Lang): string | null {
  if (!ctx.offset) return null;
  const resolve = (raw: string): { zone: string; name: string } | null => {
    if (HERE.test(raw.trim())) return ctx.zone ? { zone: ctx.zone, name: tr(l, "aquí", "here", "aqui") } : null;
    const p = findMany(raw)?.places[0] ?? findPlace(raw);
    return p ? { zone: p.zone, name: p.name[l] } : null;
  };
  const A = resolve(a);
  const B = resolve(b);
  if (!A || !B) return null;
  const t = ctx.now.getTime();
  const oa = ctx.offset(A.zone, t);
  const ob = ctx.offset(B.zone, t);
  if (oa === null || ob === null) return null;
  const diff = ob - oa;
  if (diff === 0) return tr(l, `Ninguna: en ${A.name} y en ${B.name} es la misma hora.`, `None: ${A.name} and ${B.name} are on the same time.`, `Nenhuma: em ${A.name} e em ${B.name} é a mesma hora.`).replace("en aquí", "aquí").replace("em aqui", "aqui");
  const noonB = (((12 * 60 + diff) % 1440) + 1440) % 1440;
  const nextDay = 12 * 60 + diff >= 1440 ? tr(l, " del día siguiente", " the next day", " do dia seguinte") : 12 * 60 + diff < 0 ? tr(l, " del día anterior", " the day before", " do dia anterior") : "";
  // Con el horario de verano la diferencia cambia: se dice si pasa en el próximo año.
  let varies: number | null = null;
  for (let m = 1; m <= 12 && varies === null; m++) {
    const at = t + m * 30 * 86_400_000;
    const x = (ctx.offset(B.zone, at) ?? ob) - (ctx.offset(A.zone, at) ?? oa);
    if (x !== diff) varies = x;
  }
  const change = varies === null ? "" : tr(l, ` Con el horario de verano pasan a ser ${spanText(varies, l)}.`, ` With daylight saving time it becomes ${spanText(varies, l)}.`, ` Com o horário de verão passam a ser ${spanText(varies, l)}.`);
  return tr(
    l,
    `Hay ${spanText(diff, l)}: cuando en ${A.name} son las ${clockText(720, l)}, en ${B.name} son las ${clockText(noonB, l)}${nextDay}.${change}`,
    `${spanText(diff, l)}: when it's ${clockText(720, l)} in ${A.name}, it's ${clockText(noonB, l)}${nextDay} in ${B.name}.${change}`,
    `São ${spanText(diff, l)}: quando em ${A.name} são ${clockText(720, l)}, em ${B.name} são ${clockText(noonB, l)}${nextDay}.${change}`,
  ).replace("en aquí", "aquí").replace("in here", "here").replace("em aqui", "aqui");
}
