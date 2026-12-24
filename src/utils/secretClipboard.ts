/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Copying a secret (the backup key) — offensive audit, 0.1.18.
 *
 * Before: a plain clipboard write. The key stayed on the clipboard forever,
 * showed in the keyboard's suggestion strip and was saved in clipboard
 * history (Gboard, Samsung), where any app or person with the phone could
 * find it later. Now: copied as sensitive (native, Android 13+ hides it) and
 * removed after SECRET_CLIPBOARD_TTL_MS if it's still there — also when NIDO
 * comes back to the foreground after that time (timers don't run in the
 * background).
 */

import { sha256Hex } from "../models/sha256";

export const SECRET_CLIPBOARD_TTL_MS = 60_000;

export interface SecretClipboardDeps {
  copySensitive: (text: string) => Promise<boolean>;
  clearIfEquals: (text: string) => Promise<boolean | null>;
  copyPlain: (text: string) => Promise<void>;
  readPlain: () => Promise<string>;
  now: () => number;
  setTimer: (fn: () => void, ms: number) => unknown;
  onForeground: (fn: () => void) => () => void;
  /**
   * S18: la guarda durable del borrado pendiente. El temporizador
   * y el oyente de primer plano viven en memoria: si el proceso
   * muere antes del TTL, nadie borraba el secreto. La guarda lo
   * deja anotado en el almacén privado cifrado (el mismo de los
   * ajustes privados) y el arranque lo retoma. Opcional: sin
   * guarda, el comportamiento es el de siempre.
   */
  //
  // SN-1 (auditoría 2026-12-23): la guarda anota solo la HUELLA
  // (SHA-256) del secreto, nunca el secreto: con la bóveda activada,
  // guardar la clave de respaldo en SecureStore la dejaba fuera de la
  // protección de PIN/huella hasta el siguiente arranque. Al arrancar
  // se lee el portapapeles y solo se borra si su huella coincide.
  savePendingClear?: (fingerprint: string, until: number) => Promise<void>;
  loadPendingClear?: () => Promise<{ fingerprint: string; until: number } | null>;
  dropPendingClear?: () => Promise<void>;
}

/** SN-1: la huella que la guarda anota en lugar del secreto. */
export function secretFingerprint(text: string): string {
  return sha256Hex(new TextEncoder().encode(text));
}

let pending: { text: string; until: number; stop: () => void } | null = null;

async function clearNow(deps: SecretClipboardDeps, text: string): Promise<void> {
  const native = await deps.clearIfEquals(text).catch(() => null);
  if (native !== null) return;
  try {
    if ((await deps.readPlain()) === text) await deps.copyPlain("");
  } catch {
    // Best-effort: nothing else to do.
  }
}

function armPendingClear(deps: SecretClipboardDeps, text: string, until: number): void {
  pending?.stop();
  let stopForeground: () => void = () => {};
  const finish = () => {
    if (!pending || pending.text !== text) return;
    if (deps.now() < until) return;
    pending.stop();
    pending = null;
    void clearNow(deps, text);
    void deps.dropPendingClear?.().catch(() => {}); // silencio-justificado: retirar la anotación es de mejor esfuerzo; si falla, el arranque la encuentra vencida y borra igual
  };
  stopForeground = deps.onForeground(finish);
  pending = { text, until, stop: () => stopForeground() };
  deps.setTimer(finish, Math.max(0, until - deps.now()) + 50);
}

export async function copySecretWith(deps: SecretClipboardDeps, text: string): Promise<void> {
  if (!(await deps.copySensitive(text).catch(() => false))) await deps.copyPlain(text);
  const until = deps.now() + SECRET_CLIPBOARD_TTL_MS;
  // S18: la anotación durable va antes de armar el temporizador:
  // si el proceso muere en cualquier punto tras la copia, el
  // arranque encuentra el borrado pendiente.
  await deps.savePendingClear?.(secretFingerprint(text), until).catch(() => {}); // silencio-justificado: si la guarda no se puede escribir, el borrado sigue por el temporizador de siempre
  armPendingClear(deps, text, until);
}

/**
 * S18: el arranque retoma el borrado pendiente que un proceso
 * muerto dejó anotado. Si el plazo ya pasó, borra ahora; si no,
 * rearma el temporizador y el oyente con el tiempo que queda.
 * Sin anotación, no hace nada. Nunca lanza.
 *
 * SN-1: la anotación solo lleva la huella. Se lee el portapapeles y
 * se compara su huella: si no coincide, la persona ya copió otra
 * cosa y no hay nada que borrar. Si el portapapeles sale vacío
 * puede ser que Android aún no deje leerlo (la ventana todavía no
 * tiene el foco al arrancar): se reintenta una vez, poco después y
 * al volver a primer plano, y la anotación se retira tras ese
 * intento.
 */
export const RESUME_RETRY_MS = 1_500;

export async function resumePendingSecretClear(deps: SecretClipboardDeps): Promise<void> {
  try {
    const saved = await deps.loadPendingClear?.().catch(() => null); // silencio-justificado: sin guarda legible no hay nada que retomar; el próximo copiado reanota el suyo
    if (!saved || typeof saved.fingerprint !== "string" || typeof saved.until !== "number") return;
    const attempt = async (last: boolean): Promise<boolean> => {
      const text = await deps.readPlain().catch(() => ""); // silencio-justificado: un portapapeles ilegible cuenta como vacío y se reintenta
      if (!text) {
        if (last) await deps.dropPendingClear?.().catch(() => {}); // silencio-justificado: de mejor esfuerzo; una anotación que quede se reintenta en el próximo arranque
        return false;
      }
      if (secretFingerprint(text) !== saved.fingerprint) {
        await deps.dropPendingClear?.().catch(() => {}); // silencio-justificado: de mejor esfuerzo; ya no hay secreto que borrar
        return true;
      }
      if (deps.now() >= saved.until) {
        await clearNow(deps, text);
        await deps.dropPendingClear?.().catch(() => {}); // silencio-justificado: el secreto ya se borró; una anotación que quede se encuentra en el próximo arranque y se retira entonces
        return true;
      }
      armPendingClear(deps, text, saved.until);
      return true;
    };
    if (await attempt(false)) return;
    let done = false;
    let stopForeground: () => void = () => {};
    const retry = () => {
      if (done) return;
      done = true;
      stopForeground();
      void attempt(true).catch(() => {}); // silencio-justificado: higiene de arranque
    };
    stopForeground = deps.onForeground(retry);
    deps.setTimer(retry, RESUME_RETRY_MS);
  } catch {
    // Higiene de arranque: el próximo copiado reanota su borrado.
  }
}

/** Test hook. */
export function _resetSecretClipboard(): void {
  pending?.stop();
  pending = null;
}

/**
 * SN-1: la clave de la guarda en el almacén privado. Tiene que llevar el
 * prefijo «nido_private_»: readPrivateSetting/writePrivateSetting lanzan
 * con cualquier otra, y hasta la 0.1.157 se llamaba
 * «secret_clipboard_pending», así que la guarda nunca se escribía.
 */
export const PENDING_CLEAR_KEY = "nido_private_secret_clipboard_pending";

/**
 * SN-1: la guarda durable sobre el almacén privado cifrado. Aparte de
 * realDeps para que las pruebas la ejerzan con la validación real de
 * claves de keyManager.
 */
export function privateStoreGuard(store: {
  readPrivateSetting: (key: string) => Promise<string | null | undefined>;
  writePrivateSetting: (key: string, value: string | null) => Promise<boolean>;
}): Pick<SecretClipboardDeps, "savePendingClear" | "loadPendingClear" | "dropPendingClear"> {
  return {
    savePendingClear: async (fingerprint, until) => {
      await store.writePrivateSetting(PENDING_CLEAR_KEY, JSON.stringify({ fingerprint, until }));
    },
    loadPendingClear: async () => {
      const raw = await store.readPrivateSetting(PENDING_CLEAR_KEY);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw) as { fingerprint?: unknown; until?: unknown };
        return typeof parsed.fingerprint === "string" && typeof parsed.until === "number"
          ? { fingerprint: parsed.fingerprint, until: parsed.until }
          : null;
      } catch {
        return null;
      }
    },
    dropPendingClear: async () => {
      await store.writePrivateSetting(PENDING_CLEAR_KEY, null);
    },
  };
}

async function realDeps(): Promise<SecretClipboardDeps> {
  const Clipboard = await import("expo-clipboard");
  const { AppState } = await import("react-native");
  const secure = await import("nido-secure-dialog");
  const keyManager = await import("../privacy/keyManager");
  return {
    copySensitive: secure.copySensitive,
    clearIfEquals: secure.clearClipboardIfEquals,
    copyPlain: async (t) => {
      await Clipboard.setStringAsync(t);
    },
    readPlain: () => Clipboard.getStringAsync(),
    now: () => Date.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    onForeground: (fn) => {
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") fn();
      });
      return () => sub.remove();
    },
    // S18: la guarda vive en el almacén privado cifrado, junto a
    // los demás ajustes privados. SN-1: solo la huella del secreto.
    ...privateStoreGuard(keyManager),
  };
}

/** Copies `text` as a secret using the real clipboard, native module and AppState. */
export async function copySecret(text: string): Promise<void> {
  return copySecretWith(await realDeps(), text);
}

/**
 * S18: lo que el arranque llama para retomar el borrado que un
 * proceso muerto dejó pendiente. Nunca lanza.
 */
export async function resumePendingSecretClearNow(): Promise<void> {
  try {
    await resumePendingSecretClear(await realDeps());
  } catch {
    // Sin almacén o sin portapapeles: nada que retomar.
  }
}

/**
 * Blindaje 0.1.44: copia marcada como sensible SIN borrado automático. Para
 * datos que no son secretos pero sí personales (el código de emparejamiento:
 * nombre + claves públicas) y que el usuario puede necesitar pegar más tarde.
 * Android 13+ no lo muestra en la vista previa del portapapeles ni en el
 * historial del teclado. Si el módulo nativo no está, copia normal.
 */
export async function copyPrivate(text: string): Promise<void> {
  const Clipboard = await import("expo-clipboard");
  const secure = await import("nido-secure-dialog");
  const ok = await secure.copySensitive(text).catch(() => false);
  if (!ok) await Clipboard.setStringAsync(text);
}
