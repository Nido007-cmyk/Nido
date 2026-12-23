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
import { OFFICIAL_LOOK, sameLook, type MascotLook } from "../../mascot/look";
import { getMascotLook, setMascotLook } from "../../models/settings";

let look: MascotLook = OFFICIAL_LOOK;
/** Nadie ha abierto todavía el editor. Hasta leer lo guardado, se supone que sí. */
let untouched = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function wear(next: MascotLook, isNew: boolean): void {
  if (sameLook(look, next) && untouched === isNew) return;
  if (!sameLook(look, next)) look = next;
  untouched = isNew;
  listeners.forEach((l) => l());
}

/** Lee lo guardado, una vez. Si no se puede, NIDO va como siempre. */
export function loadLook(): Promise<void> {
  loading ??= getMascotLook()
    .then((saved) => wear(saved ?? OFFICIAL_LOOK, saved === null))
    .catch((err) => {
      loading = null;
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

export function useMascotLook(): MascotLook {
  useEffect(() => void loadLook(), []);
  return useSyncExternalStore(subscribe, () => look, () => look);
}

/** ¿Sigue como vino, sin que nadie haya abierto el editor? */
export function useMascotUntouched(): boolean {
  useEffect(() => void loadLook(), []);
  return useSyncExternalStore(subscribe, () => untouched, () => untouched);
}

/** Solo para las pruebas. */
export function resetLookForTests(): void {
  look = OFFICIAL_LOOK;
  untouched = false;
  loading = null;
  listeners.clear();
}
