/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * launchActions.ts — NIDO desde fuera de la app (0.1.10).
 *
 * El módulo nativo nido-launch guarda una "acción pendiente" cuando NIDO se
 * abre desde "Compartir", el texto seleccionado en otra app, el widget, el
 * botón del asistente, un atajo del icono o el acceso rápido de la barra de
 * ajustes. El chat la recoge cuando ya está visible (después del bloqueo y de
 * la bóveda) y la aplica. La emergencia es la única que no espera.
 *
 * Regla de seguridad: lo compartido viene de OTRA app y no es de confianza. El
 * texto solo se coloca en el campo de texto, y con fotos y PDF se pregunta qué
 * hacer; el usuario decide si lo envía. Nunca se envía ni se ejecuta solo.
 */
import { openAndExpectReturn } from "../utils/systemDialogs";

export type LaunchAction =
  | { action: "new_chat" }
  | { action: "p2p" }
  | { action: "voice" }
  | { action: "paper" }
  | { action: "emergency" }
  /** Fotos o PDF compartidos: se recogen con takeSharedFiles. */
  | { action: "files" }
  /** El texto que la persona seleccionó en otra app. */
  | { action: "selection"; text: string }
  | { action: "share"; text: string };

/** Un fichero compartido con NIDO, ya copiado a su caché. */
export interface SharedFile {
  uri: string;
  name: string;
  mime: string;
  kind: "image" | "pdf";
}

const BARE = ["new_chat", "p2p", "voice", "paper", "emergency", "files"] as const;

const MAX_SHARED_CHARS = 4000;

/** Valida lo que entrega el módulo nativo (puro, testeable). */
export function parseLaunchAction(raw: unknown): LaunchAction | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { action?: unknown; text?: unknown };
  const bare = BARE.find((a) => a === r.action);
  if (bare) return { action: bare };
  if ((r.action === "share" || r.action === "selection") && typeof r.text === "string") {
    // Quita caracteres de control (salvo saltos de línea y tabulador).
    const text = r.text
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .trim()
      .slice(0, MAX_SHARED_CHARS);
    return text ? { action: r.action, text } : null;
  }
  return null;
}

interface NativeLaunch {
  getPendingAction(): unknown;
  restart?(): boolean;
  setShortcuts(items: Array<{ id: string; label: string }>): boolean;
  takeEmergency?(): boolean;
  takeSharedFiles?(): Promise<unknown>;
  isAssistant?(): boolean | null;
  openAssistantSettings?(): void;
  canPinWidget?(): boolean;
  pinWidget?(): boolean;
  addListener(event: "onLaunchAction", listener: () => void): { remove(): void };
}

function native(): NativeLaunch | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require("nido-launch") as { default?: NativeLaunch };
    return m?.default && typeof m.default.getPendingAction === "function" ? m.default : null;
  } catch {
    return null;
  }
}

let held = false;

/**
 * Al salir de NIDO se guarda lo que llegue hasta que el chat vuelva a montarse.
 * Con NIDO abierto detrás, Android entrega lo compartido ANTES de volver a la
 * pantalla: el chat que estaba a punto de bloquearse lo recogía y se perdía con
 * él, y la persona veía el chat vacío (tablet emulada, 2026-12-29).
 */
export function holdLaunchActions(on: boolean): void {
  held = on;
}

/** Recoge (y borra) la acción pendiente, si la hay. Nunca lanza. */
export function takeLaunchAction(from: Pick<NativeLaunch, "getPendingAction"> | null = native()): LaunchAction | null {
  if (held) return null;
  try {
    return parseLaunchAction(from?.getPendingAction());
  } catch {
    return null;
  }
}

/** ¿Tocaron SOS en el widget? La emergencia se abre también con NIDO bloqueado. */
export function takeEmergencyLaunch(): boolean {
  try {
    return native()?.takeEmergency?.() === true;
  } catch {
    return false;
  }
}

/** Valida lo copiado por el módulo nativo (puro, testeable). */
export function parseSharedFiles(raw: unknown): { files: SharedFile[]; failed: number } {
  const r = (raw ?? {}) as { files?: unknown; failed?: unknown };
  const files: SharedFile[] = [];
  let failed = typeof r.failed === "number" && r.failed > 0 ? Math.floor(r.failed) : 0;
  for (const f of Array.isArray(r.files) ? (r.files as Array<Record<string, unknown> | null>) : []) {
    const mime = typeof f?.mime === "string" ? f.mime : "";
    const kind = mime === "application/pdf" ? "pdf" : mime.startsWith("image/") ? "image" : null;
    if (f && typeof f.uri === "string" && f.uri.startsWith("file://") && kind) {
      const ext = /\.[a-z0-9]{2,5}$/i;
      const given = typeof f.name === "string" ? f.name.trim() : "";
      // Hay apps que comparten sin nombre o sin extensión, y por ella se sabe cómo leerlo.
      const name = ext.test(given) ? given : (given || "NIDO") + (ext.exec(f.uri)?.[0] ?? "");
      files.push({ uri: f.uri, name, mime, kind });
    } else failed++;
  }
  return { files, failed };
}

/** Las fotos y PDF que otra app compartió. Nunca lanza: lo que no se pudo copiar cuenta en `failed`. */
export async function takeSharedFiles(): Promise<{ files: SharedFile[]; failed: number }> {
  try {
    return parseSharedFiles(await native()?.takeSharedFiles?.());
  } catch (e) {
    console.warn("[compartir]", e instanceof Error ? e.message : String(e));
    return { files: [], failed: 1 };
  }
}

/** ¿Es NIDO el asistente del teléfono? null: no se sabe. */
export function isPhoneAssistant(): boolean | null {
  try {
    return native()?.isAssistant?.() ?? null;
  } catch {
    return null;
  }
}

/** Abre la pantalla de Android donde se elige el asistente. Rechaza si no se pudo. */
export function chooseAssistant(n: Pick<NativeLaunch, "openAssistantSettings"> | null = native()): Promise<void> {
  return openAndExpectReturn(() => {
    if (!n?.openAssistantSettings) throw new Error("sin módulo");
    n.openAssistantSettings();
  });
}

export function canPinWidget(): boolean {
  try {
    return native()?.canPinWidget?.() === true;
  } catch {
    return false;
  }
}

/** Le pide a la pantalla de inicio que ofrezca el widget. Rechaza si no quiso. */
export function pinWidget(n: Pick<NativeLaunch, "pinWidget"> | null = native()): Promise<void> {
  return openAndExpectReturn(() => {
    if (n?.pinWidget?.() !== true) throw new Error("la pantalla de inicio no quiso");
  });
}

/**
 * Cierra NIDO del todo y lo abre como recién tocado el icono: tras borrar todo o
 * restaurar un respaldo, nada de lo de antes puede seguir en memoria. Antes se
 * sueltan los modelos, que son código nativo. Solo vuelve, con false, si no se pudo.
 */
export async function relaunchApp(n: Pick<NativeLaunch, "restart"> | null = native()): Promise<boolean> {
  try {
    if (typeof n?.restart !== "function") return false;
    const [{ llamaEngine }, { embeddingEngine }] = await Promise.all([import("../inference/LlamaEngine"), import("../rag/embed")]);
    await Promise.allSettled([llamaEngine.unload(), embeddingEngine.unload()]);
    return n.restart() === true;
  } catch (e) {
    console.warn("[relaunch]", e instanceof Error ? e.message : String(e));
    return false;
  }
}

/** Avisa cuando llega una acción con NIDO ya abierto. Devuelve la baja. */
export function onLaunchAction(listener: () => void): () => void {
  try {
    const sub = native()?.addListener("onLaunchAction", listener);
    return () => sub?.remove();
  } catch {
    return () => {};
  }
}

/** Registra los atajos del icono con los textos en el idioma actual. */
export function registerShortcuts(labels: { newChat: string; p2p: string }): void {
  try {
    native()?.setShortcuts([
      { id: "new_chat", label: labels.newChat },
      { id: "p2p", label: labels.p2p },
    ]);
  } catch {
    /* sin atajos: no es crítico */
  }
}
