/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * 0.1.79 — «Permitir capturas de pantalla» (petición del dueño: quería
 * capturas reales de la app para sus publicaciones y FLAG_SECURE las
 * bloqueaba todas).
 *
 * Reglas:
 *  - Apagado por defecto. MainActivity arranca SIEMPRE protegida
 *    (plugins/withFlagSecure.js); solo se quita si la persona lo activa.
 *  - Aunque esté activado, las pantallas con secretos (la clave del
 *    respaldo, escribir la clave al restaurar, el código QR para
 *    emparejar) vuelven a proteger la ventana mientras están a la vista
 *    («retenciones»). Los diálogos seguros tienen su propia ventana
 *    protegida y no dependen de esto.
 *  - Borrar todos los datos lo vuelve a apagar.
 *  - Si algo falla (sin módulo nativo, sin actividad), la ventana se
 *    queda como estaba al arrancar: protegida.
 *  - Cambiar el tamaño de la letra o el idioma del teléfono hace que
 *    Android cree la ventana de nuevo con NIDO abierto, y la nueva nace
 *    protegida. Aquí se recordaba «ya está abierta» y no se volvía a
 *    pedir: las capturas permitidas salían en negro hasta reabrir NIDO.
 *    `recheck()` no se fía de lo aplicado antes y lo pide otra vez.
 */

export type SecureWindowBackend = (secure: boolean) => Promise<boolean | null>;

/** ¿Debe estar protegida la ventana? */
export function windowShouldBeSecure(allowed: boolean, holds: number): boolean {
  return !allowed || holds > 0;
}

export interface ScreenCaptureController {
  /** Aplica la preferencia guardada (al arrancar). */
  setAllowed(allowed: boolean): Promise<void>;
  /** La ventana puede ser otra: vuelve a pedir el estado que toca, sin fiarse de lo aplicado antes. */
  recheck(): Promise<void>;
  /** Una pantalla con secretos a la vista: protege hasta que se suelte. */
  hold(): () => void;
  /** Estado aplicado a la ventana (true = protegida). */
  applied(): boolean;
  /** Espera a que se apliquen los cambios pendientes. */
  settled(): Promise<void>;
}

export function createScreenCaptureController(backend: SecureWindowBackend): ScreenCaptureController {
  let allowed = false;
  let holds = 0;
  // La ventana nace protegida (FLAG_SECURE en onCreate).
  let applied = true;
  // ¿Se sabe de verdad cómo está la ventana? Si no, se pide aunque parezca que ya está.
  let known = true;
  // Los cambios se aplican en orden: el último pedido es el que queda.
  let chain: Promise<void> = Promise.resolve();

  const sync = (): Promise<void> => {
    chain = chain.then(async () => {
      const want = windowShouldBeSecure(allowed, holds);
      if (known && want === applied) return;
      const got = await backend(want).catch(() => null);
      // Sin confirmación del nativo, no se sabe: se asume protegida y se
      // vuelve a pedir la próxima vez, para quitarla o para ponerla.
      known = got !== null;
      applied = got === null ? true : got;
    });
    return chain;
  };

  return {
    setAllowed(next) {
      allowed = next;
      return sync();
    },
    recheck() {
      chain = chain.then(() => {
        known = false;
      });
      return sync();
    },
    hold() {
      holds++;
      void sync();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holds--;
        void sync();
      };
    },
    applied: () => applied,
    settled: () => chain,
  };
}

let shared: ScreenCaptureController | null = null;
const RETRY_MS = 1500;

/** El controlador de la app, sobre el módulo nativo NidoSecureDialog. */
export function screenCapture(): ScreenCaptureController {
  if (!shared) {
    shared = createScreenCaptureController(async (secure) => {
      const { setWindowSecure } = await import("nido-secure-dialog");
      return setWindowSecure(secure);
    });
  }
  return shared;
}

/** Al montarse la app (al arrancar, o si Android crea la pantalla de nuevo): lee la preferencia y la aplica. Nunca lanza. */
export async function initScreenCapture(): Promise<void> {
  try {
    const { getScreenCaptureAllowed } = await import("../models/settings");
    const allowed = await getScreenCaptureAllowed();
    const c = screenCapture();
    await c.setAllowed(allowed);
    await c.recheck();
    if (!allowed || !c.applied()) return;
    // Permitidas y la ventana sigue protegida: hay un secreto a la vista, o
    // Android aún no tenía lista la pantalla nueva. Un segundo intento.
    await new Promise((done) => setTimeout(done, RETRY_MS));
    await c.recheck();
  } catch {
    // Fallo leyendo la preferencia: la ventana sigue protegida.
  }
}

/** Desde Ajustes: guarda y aplica. */
export async function setScreenCaptureAllowed(allowed: boolean): Promise<void> {
  const { setScreenCaptureAllowedSetting } = await import("../models/settings");
  await setScreenCaptureAllowedSetting(allowed);
  await screenCapture().setAllowed(allowed);
}
