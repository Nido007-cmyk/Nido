/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El aspecto que lleva puesto NIDO, uno para toda la app: al cambiarlo en el
 * editor cambian a la vez la cabecera, los mensajes y las pantallas vacías.
 */
import { useEffect, useSyncExternalStore } from "react";
import { OFFICIAL_LOOK, sameLook, wearable, type MascotLook } from "../../mascot/look";
import { getMascotHidden, getMascotLook, setMascotHidden, setMascotLook } from "../../models/settings";
import { getExtras, loadExtras, subscribeExtras } from "./extras";

let look: MascotLook = OFFICIAL_LOOK;
/** Nadie ha abierto todavía el editor. Hasta leer lo guardado se da por abierto: así no se ofrece «Vísteme» de más. */
let untouched = false;
let loading: Promise<void> | null = null;
/** Ya se leyó lo guardado (o no se pudo y se sigue con lo de fábrica): el aspecto y si va escondido. */
let lookRead = false;
let hiddenRead = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

function wear(next: MascotLook, isNew: boolean): void {
  if (sameLook(look, next) && untouched === isNew) return;
  if (!sameLook(look, next)) look = next;
  untouched = isNew;
  listeners.forEach((l) => l());
}

/** Lee lo guardado, una vez. Si no se puede, NIDO va como siempre. */
export function loadLook(): Promise<void> {
  // Los complementos instalados se leen a la vez: sin ellos, lo que se llevaba de ellos se ve con lo de fábrica.
  loading ??= Promise.all([getMascotLook(), loadExtras()])
    .then(([saved]) => {
      lookRead = true;
      wear(saved ?? OFFICIAL_LOOK, saved === null);
      tell();
    })
    .catch((err) => {
      loading = null;
      // Sin poder leerlo, NIDO va como de fábrica: no se le hace esperar.
      lookRead = true;
      tell();
      console.warn("[mascota] no se pudo leer el aspecto:", err instanceof Error ? err.message : err);
    });
  return loading;
}

/** Lo pone ya y lo guarda. Si no se puede guardar, vuelve al que llevaba y lanza el error. */
export async function saveLook(next: MascotLook): Promise<void> {
  const before = { look, untouched };
  wear(next, false);
  try {
    await setMascotLook(next);
  } catch (err) {
    if (sameLook(look, next)) wear(before.look, before.untouched);
    throw err;
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Lo que se enseña: lo guardado, con cada complemento que no esté instalado cambiado por lo de fábrica. */
let shown: { look: MascotLook | null; ready: boolean; value: MascotLook } = { look: null, ready: false, value: OFFICIAL_LOOK };
function shownLook(): MascotLook {
  const ready = getExtras().ready;
  if (shown.look !== look || shown.ready !== ready) shown = { look, ready, value: wearable(look, ready) };
  return shown.value;
}
const subscribeShown = (l: () => void) => {
  const a = subscribe(l);
  const b = subscribeExtras(l);
  return () => {
    a();
    b();
  };
};

export function useMascotLook(): MascotLook {
  useEffect(() => void loadLook(), []);
  return useSyncExternalStore(subscribeShown, shownLook, shownLook);
}

/** ¿Sigue como vino, sin que nadie haya abierto el editor? */
export function useMascotUntouched(): boolean {
  useEffect(() => void loadLook(), []);
  return useSyncExternalStore(subscribe, () => untouched, () => untouched);
}

/**
 * 2026-12-23: la persona puede esconder a NIDO en toda la app (Ajustes ›
 * Tu mascota). De fábrica se ve; si no se puede leer lo guardado, también.
 */
let hidden = false;
let hiddenLoading: Promise<void> | null = null;

function setHidden(next: boolean): void {
  if (hidden === next) return;
  hidden = next;
  listeners.forEach((l) => l());
}

export function loadHidden(): Promise<void> {
  hiddenLoading ??= Promise.resolve()
    .then(() => getMascotHidden())
    .then((saved) => {
      hiddenRead = true;
      setHidden(saved === true);
      tell();
    })
    .catch(() => {
      // silencio-justificado: sin poder leerlo, NIDO se ve, que es lo de fábrica
      hiddenLoading = null;
      hiddenRead = true;
      tell();
    });
  return hiddenLoading;
}

/** Lo pone ya y lo guarda. Si no se puede guardar, vuelve a como estaba y lanza el error. */
export async function saveHidden(next: boolean): Promise<void> {
  const before = hidden;
  setHidden(next);
  try {
    await setMascotHidden(next);
  } catch (err) {
    if (hidden === next) setHidden(before);
    throw err;
  }
}

/** ¿Pidió la persona esconder a NIDO? */
export function useMascotHidden(): boolean {
  useEffect(() => void loadHidden(), []);
  return useSyncExternalStore(subscribe, () => hidden, () => hidden);
}

/** ¿Ya se sabe cómo va y si va escondido? Hasta entonces, lo que depende de eso espera. */
export function useMascotLoaded(): boolean {
  useEffect(() => {
    void loadLook();
    void loadHidden();
  }, []);
  return useSyncExternalStore(subscribe, () => lookRead && hiddenRead, () => lookRead && hiddenRead);
}

/** Solo para las pruebas. */
export function resetLookForTests(): void {
  look = OFFICIAL_LOOK;
  untouched = false;
  loading = null;
  hidden = false;
  hiddenLoading = null;
  lookRead = false;
  hiddenRead = false;
  listeners.clear();
}
