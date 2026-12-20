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
  savePendingClear?: (text: string, until: number) => Promise<void>;
  loadPendingClear?: () => Promise<{ text: string; until: number } | null>;
  dropPendingClear?: () => Promise<void>;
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
  await deps.savePendingClear?.(text, until).catch(() => {}); // silencio-justificado: si la guarda no se puede escribir, el borrado sigue por el temporizador de siempre
  armPendingClear(deps, text, until);
}

/**
 * S18: el arranque retoma el borrado pendiente que un proceso
 * muerto dejó anotado. Si el plazo ya pasó, borra ahora; si no,
 * rearma el temporizador y el oyente con el tiempo que queda.
 * Sin anotación, no hace nada. Nunca lanza.
 */
export async function resumePendingSecretClear(deps: SecretClipboardDeps): Promise<void> {
  try {
    const saved = await deps.loadPendingClear?.().catch(() => null); // silencio-justificado: sin guarda legible no hay nada que retomar; el próximo copiado reanota el suyo
    if (!saved || typeof saved.text !== "string" || typeof saved.until !== "number") return;
    if (deps.now() >= saved.until) {
      await clearNow(deps, saved.text);
      await deps.dropPendingClear?.().catch(() => {}); // silencio-justificado: el secreto ya se borró; una anotación que quede se encuentra vencida en el próximo arranque y se retira entonces
      return;
    }
    armPendingClear(deps, saved.text, saved.until);
  } catch {
    // Higiene de arranque: el próximo copiado reanota su borrado.
  }
}

/** Test hook. */
export function _resetSecretClipboard(): void {
  pending?.stop();
  pending = null;
}

const PENDING_CLEAR_KEY = "secret_clipboard_pending";

async function realDeps(): Promise<SecretClipboardDeps> {
  const Clipboard = await import("expo-clipboard");
  const { AppState } = await import("react-native");
  const secure = await import("nido-secure-dialog");
  const { readPrivateSetting, writePrivateSetting } = await import("../privacy/keyManager");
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
    // los demás ajustes privados: el secreto anotado no queda en
    // claro en ningún fichero nuevo.
    savePendingClear: async (text, until) => {
      await writePrivateSetting(PENDING_CLEAR_KEY, JSON.stringify({ text, until }));
    },
    loadPendingClear: async () => {
      const raw = await readPrivateSetting(PENDING_CLEAR_KEY);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw) as { text?: unknown; until?: unknown };
        return typeof parsed.text === "string" && typeof parsed.until === "number"
          ? { text: parsed.text, until: parsed.until }
          : null;
      } catch {
        return null;
      }
    },
    dropPendingClear: async () => {
      await writePrivateSetting(PENDING_CLEAR_KEY, null);
    },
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
