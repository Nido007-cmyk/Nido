/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * oneFix.ts: dónde está el teléfono, una sola vez, para una pregunta del
 * chat («¿dónde estoy?», «la farmacia más cercana»). Enciende el GPS, espera
 * un fijo y lo apaga. No guarda ni envía nada.
 */
import * as NidoGeo from "nido-geo";
import type { GeoFix } from "nido-geo";

export type OneFix =
  | { ok: true; fix: GeoFix }
  | { ok: false; why: "permission" | "precise" | "off" | "none" | "timeout" };

/** Cuánto se espera un fijo nuevo cuando ya hay uno anterior, y cuánto si no hay ninguno. */
const FRESH_MS = 2500;

export async function oneFix(ask: () => Promise<void>, timeoutMs = 12_000): Promise<OneFix> {
  if (!NidoGeo.isAvailable() || !NidoGeo.hasGps()) return { ok: false, why: "none" };
  if (NidoGeo.locationPermission() !== "precise") await ask();
  const permission = NidoGeo.locationPermission();
  if (permission === "none") return { ok: false, why: "permission" };
  if (permission === "approximate") return { ok: false, why: "precise" };
  if (!NidoGeo.isGpsEnabled()) return { ok: false, why: "off" };
  return new Promise<OneFix>((resolve) => {
    let last: GeoFix | null = null;
    let done = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const finish = (out: OneFix) => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      sub.remove();
      NidoGeo.stopLocation();
      resolve(out);
    };
    const sub = NidoGeo.addLocationListener((fix) => {
      last = fix;
      if (fix.live) finish({ ok: true, fix });
      else timers.push(setTimeout(() => last && finish({ ok: true, fix: last }), FRESH_MS));
    });
    timers.push(setTimeout(() => finish(last ? { ok: true, fix: last } : { ok: false, why: "timeout" }), timeoutMs));
    const started = NidoGeo.startLocation(1000);
    if (started !== "started") finish({ ok: false, why: started === "no-gps" ? "off" : started === "approximate-only" ? "precise" : started === "no-permission" ? "permission" : "none" });
  });
}
