/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Los complementos de NIDO: sombreros, cosas para la mano y lugares que no vienen
 * con la app. Se descargan aparte, como los demás paquetes del catálogo firmado
 * (src/models/manifest.ts, entrada «mascot-extras»), y se pueden borrar.
 *
 * El paquete es un JSON con cada pieza en WebP (base64), su recuadro en la
 * cuadrícula de 720, las muestras del editor, las piezas del NIDO pequeño, dónde
 * va el brote con cada sombrero nuevo y el cielo de cada lugar. Al instalarlo se
 * comprueba entero (formato, nombres, recuadros, colores) y solo entonces se
 * escribe en documentDirectory/mascot-extras/, primero en una carpeta aparte que
 * luego ocupa su sitio de una vez. Sin red, sin cuentas.
 */
import * as FileSystem from "expo-file-system/legacy";
import { useSyncExternalStore } from "react";
import { ADDON_OPTIONS } from "../../mascot/look";
import { EXTRAS_BOXES, EXTRAS_SPROUT_AT } from "./extras.generated";

export const EXTRAS_FORMAT = "nido-mascot-extras";
export const EXTRAS_VERSION = 1;

type Box = { x: number; y: number; w: number; h: number };
export interface ExtrasPack {
  format: typeof EXTRAS_FORMAT;
  version: number;
  layers: Record<string, Box & { webp: string }>;
  thumbs: Record<string, string>;
  avatar: Record<string, Box & { rgba: string }>;
  sprout: Record<string, { x: number; y: number }>;
  scenes: Record<string, { sky: string; webp: string }>;
}

/** Lo que la app usa ya instalado: las imágenes son ficheros, no texto en memoria. */
export interface Extras {
  ready: boolean;
  layers: Record<string, Box & { uri: string }>;
  thumbs: Record<string, string>;
  avatar: Record<string, Box & { rgba: string }>;
  sprout: Record<string, { x: number; y: number }>;
  scenes: Record<string, { sky: string; uri: string }>;
}

const EMPTY: Extras = Object.freeze({ ready: false, layers: {}, thumbs: {}, avatar: {}, sprout: {}, scenes: {} });
let extras: Extras = EMPTY;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

export const extrasDir = (): string => `${FileSystem.documentDirectory}mascot-extras/`;

const hats = ADDON_OPTIONS.hat ?? [];
const objects = ADDON_OPTIONS.object ?? [];
const scenes = ADDON_OPTIONS.scene ?? [];
/** Las piezas que puede traer el paquete: solo las de sus complementos, nunca una de fábrica. */
const LAYER = new RegExp(`^(?:(?:hat|back)-(?:${hats.join("|")})|object-(?:${objects.join("|")}))$`);
const THUMB = new RegExp(`^(?:hat-(?:${hats.join("|")})|object-(?:${objects.join("|")})|scene-(?:${scenes.join("|")}))$`);
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;
/** Lo más que puede pesar una imagen del paquete, en base64. */
const MAX_IMAGE = 6_000_000;

const finite = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const isBox = (b: unknown): b is Box => {
  const o = b as Box;
  return !!o && finite(o.x, -720, 1440) && finite(o.y, -720, 1440) && finite(o.w, 1, 1440) && finite(o.h, 1, 1440);
};
const image = (s: unknown): s is string => typeof s === "string" && s.length > 0 && s.length <= MAX_IMAGE && B64.test(s);

/** Comprueba el paquete entero. Devuelve el porqué del primer fallo, o el paquete. */
export function parseExtrasPack(text: string): { ok: true; pack: ExtrasPack } | { ok: false; why: string } {
  let raw: ExtrasPack;
  try {
    raw = JSON.parse(text) as ExtrasPack;
  } catch {
    return { ok: false, why: "no es JSON" };
  }
  if (!raw || raw.format !== EXTRAS_FORMAT) return { ok: false, why: "no es un paquete de complementos" };
  if (raw.version !== EXTRAS_VERSION) return { ok: false, why: `versión ${String(raw.version)}` };
  for (const k of ["layers", "thumbs", "avatar", "sprout", "scenes"] as const) if (!raw[k] || typeof raw[k] !== "object") return { ok: false, why: `falta ${k}` };
  for (const [n, l] of Object.entries(raw.layers)) {
    if (!LAYER.test(n)) return { ok: false, why: `pieza ajena: ${n}` };
    if (!isBox(l) || !image(l.webp)) return { ok: false, why: `pieza mal formada: ${n}` };
  }
  for (const [n, t] of Object.entries(raw.thumbs)) if (!THUMB.test(n) || !image(t)) return { ok: false, why: `muestra mal formada: ${n}` };
  for (const [n, a] of Object.entries(raw.avatar)) if (!LAYER.test(n) || !isBox(a) || !image(a.rgba)) return { ok: false, why: `pieza pequeña mal formada: ${n}` };
  for (const [h, p] of Object.entries(raw.sprout)) if (!hats.includes(h) || !finite(p?.x, -200, 200) || !finite(p?.y, -200, 200)) return { ok: false, why: `brote mal formado: ${h}` };
  for (const [s, v] of Object.entries(raw.scenes)) if (!scenes.includes(s) || !/^#[0-9a-f]{6}$/i.test(v?.sky ?? "") || !image(v.webp)) return { ok: false, why: `lugar mal formado: ${s}` };
  // Trae justo las piezas que esta versión de la app espera, en su sitio: con otras, se vería descolocado.
  const same = (a: Box, b: Box) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
  for (const [n, b] of Object.entries(EXTRAS_BOXES)) if (!raw.layers[n] || !same(raw.layers[n], b)) return { ok: false, why: `pieza de otra versión: ${n}` };
  if (Object.keys(raw.layers).length !== Object.keys(EXTRAS_BOXES).length) return { ok: false, why: "piezas de más" };
  for (const [h, p] of Object.entries(EXTRAS_SPROUT_AT)) if (raw.sprout[h]?.x !== p.x || raw.sprout[h]?.y !== p.y) return { ok: false, why: `brote de otra versión: ${h}` };
  // Cada complemento llega entero: sin su pieza o su muestra se vería un hueco.
  for (const h of hats) if (!raw.layers[`hat-${h}`] || !raw.thumbs[`hat-${h}`] || !raw.sprout[h]) return { ok: false, why: `falta el sombrero ${h}` };
  for (const o of objects) if (!raw.layers[`object-${o}`] || !raw.thumbs[`object-${o}`]) return { ok: false, why: `falta ${o}` };
  for (const s of scenes) if (!raw.scenes[s] || !raw.thumbs[`scene-${s}`]) return { ok: false, why: `falta el lugar ${s}` };
  return { ok: true, pack: raw };
}

const file = (dir: string, name: string) => `${dir}${name}.webp`;

/** Lo que queda escrito: el índice sin las imágenes, que van en sus ficheros. */
function indexOf(pack: ExtrasPack) {
  return {
    format: EXTRAS_FORMAT,
    version: EXTRAS_VERSION,
    layers: Object.fromEntries(Object.entries(pack.layers).map(([n, { x, y, w, h }]) => [n, { x, y, w, h }])),
    thumbs: Object.keys(pack.thumbs),
    avatar: pack.avatar,
    sprout: pack.sprout,
    scenes: Object.fromEntries(Object.entries(pack.scenes).map(([n, { sky }]) => [n, { sky }])),
  };
}

function fromIndex(dir: string, ix: ReturnType<typeof indexOf>): Extras {
  return {
    ready: true,
    layers: Object.fromEntries(Object.entries(ix.layers).map(([n, b]) => [n, { ...b, uri: file(dir, n) }])),
    thumbs: Object.fromEntries(ix.thumbs.map((n) => [n, file(dir, `thumb-${n}`)])),
    avatar: ix.avatar,
    sprout: ix.sprout,
    scenes: Object.fromEntries(Object.entries(ix.scenes).map(([n, { sky }]) => [n, { sky, uri: file(dir, `scene-${n}`) }])),
  };
}

/** Instala el paquete ya descargado y verificado. Si algo falla, no queda nada a medias y lo de antes sigue. */
export async function installExtras(packUri: string): Promise<{ ok: true } | { ok: false; why: string }> {
  const parsed = parseExtrasPack(await FileSystem.readAsStringAsync(packUri));
  if (!parsed.ok) return parsed;
  const { pack } = parsed;
  const final = extrasDir();
  const temp = `${final.slice(0, -1)}-nuevo/`;
  await FileSystem.deleteAsync(temp, { idempotent: true });
  await FileSystem.makeDirectoryAsync(temp, { intermediates: true });
  try {
    const put = (name: string, b64: string) => FileSystem.writeAsStringAsync(file(temp, name), b64, { encoding: FileSystem.EncodingType.Base64 });
    for (const [n, l] of Object.entries(pack.layers)) await put(n, l.webp);
    for (const [n, t] of Object.entries(pack.thumbs)) await put(`thumb-${n}`, t);
    for (const [n, s] of Object.entries(pack.scenes)) await put(`scene-${n}`, s.webp);
    await FileSystem.writeAsStringAsync(`${temp}index.json`, JSON.stringify(indexOf(pack)));
    await FileSystem.deleteAsync(final, { idempotent: true });
    await FileSystem.moveAsync({ from: temp.slice(0, -1), to: final.slice(0, -1) });
  } catch (e) {
    await FileSystem.deleteAsync(temp, { idempotent: true });
    return { ok: false, why: e instanceof Error ? e.message : String(e) };
  }
  extras = fromIndex(final, indexOf(pack));
  tell();
  return { ok: true };
}

/** Lee lo instalado al abrir la app. Un índice que no se entiende cuenta como sin complementos. */
export async function loadExtras(): Promise<void> {
  const dir = extrasDir();
  try {
    const info = await FileSystem.getInfoAsync(`${dir}index.json`);
    if (!info.exists) return;
    const ix = JSON.parse(await FileSystem.readAsStringAsync(`${dir}index.json`)) as ReturnType<typeof indexOf>;
    if (ix.format !== EXTRAS_FORMAT || ix.version !== EXTRAS_VERSION) return;
    extras = fromIndex(dir, ix);
    tell();
  } catch {
    // Sin complementos: NIDO se ve con lo de fábrica.
  }
}

/** Borra los complementos. Lo que llevaba puesto de ellos vuelve a lo de fábrica, sin tocar lo guardado. */
export async function removeExtras(): Promise<void> {
  await FileSystem.deleteAsync(extrasDir(), { idempotent: true });
  extras = EMPTY;
  tell();
}

export const getExtras = (): Extras => extras;

export function subscribeExtras(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useExtras(): Extras {
  return useSyncExternalStore(subscribeExtras, getExtras, getExtras);
}

/** Para las pruebas. */
export function setExtrasForTests(next: Extras | null): void {
  extras = next ?? EMPTY;
  tell();
}
