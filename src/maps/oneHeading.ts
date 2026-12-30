/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * oneHeading.ts: una lectura de la brújula para una pregunta del chat
 * («¿hacia dónde queda el norte?»). Enciende el sensor, junta lecturas
 * durante un momento, lo apaga y devuelve el rumbo suavizado. La brújula no
 * necesita permiso. Si ya hay permiso de ubicación precisa, una posición
 * rápida corrige el rumbo magnético al del mapa; sin ella va el magnético.
 * No guarda ni envía nada.
 */
import * as NidoGeo from "nido-geo";
import type { CompassAccuracy } from "nido-geo";
import { smoothHeading, trueHeading } from "./heading";
import { oneFix } from "./oneFix";

export type OneHeading = { ok: true; deg: number; shaky: boolean } | { ok: false; why: "no-compass" | "timeout" };

/** Cuánto se escucha al sensor: unas 20 lecturas por segundo, suavizadas. */
const LISTEN_MS = 1200;
/** BR-1: si la primera lectura llega tarde, con este poco más ya hay varias que suavizar. */
const LATE_MS = 300;
const SHAKY: ReadonlySet<CompassAccuracy> = new Set(["unreliable", "low"]);

function readMagnetic(timeoutMs: number): Promise<{ deg: number; accuracy: CompassAccuracy } | null> {
  return new Promise((resolve) => {
    let mag: number | null = null;
    let accuracy: CompassAccuracy = "unknown";
    let done = false;
    let listened = false;
    let late: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(listen);
      clearTimeout(giveUp);
      clearTimeout(late);
      sub.remove();
      NidoGeo.stopHeading();
      resolve(mag === null ? null : { deg: mag, accuracy });
    };
    const sub = NidoGeo.addHeadingListener((r) => {
      mag = smoothHeading(mag, r.magneticDeg, 0.25);
      accuracy = r.accuracy;
      // Antes esperaba hasta el tope de 4 segundos aunque ya tuviera el rumbo.
      if (listened && !done) late ??= setTimeout(finish, LATE_MS);
    });
    const listen = setTimeout(() => {
      listened = true;
      if (mag !== null) finish();
    }, LISTEN_MS);
    const giveUp = setTimeout(finish, timeoutMs);
    if (NidoGeo.startHeading() !== "started") finish();
  });
}

export async function oneHeading(timeoutMs = 4000): Promise<OneHeading> {
  if (!NidoGeo.isAvailable() || !NidoGeo.hasCompass()) return { ok: false, why: "no-compass" };
  // La posición solo si ya hay permiso preciso: la brújula no lo pide.
  const fixing =
    NidoGeo.locationPermission() === "precise" && NidoGeo.isGpsEnabled()
      ? oneFix(async () => undefined, 3000).catch(() => null) // silencio-justificado: sin posición va el rumbo magnético
      : Promise.resolve(null);
  const [m, fix] = await Promise.all([readMagnetic(timeoutMs), fixing]);
  if (!m) return { ok: false, why: "timeout" };
  const decl = fix && fix.ok ? NidoGeo.declination(fix.fix.latitude, fix.fix.longitude, fix.fix.ellipsoidAltitudeM ?? 0, fix.fix.timeMs) : Number.NaN;
  return { ok: true, deg: trueHeading(m.deg, decl), shaky: SHAKY.has(m.accuracy) };
}
