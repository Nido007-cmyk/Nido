/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import * as FileSystem from "expo-file-system/legacy";
import { AssetKind } from "./manifest";
import { PersonalityId, DEFAULT_PERSONALITY_ID } from "../constants/personalities";
import { ModelRole, RoutingPreset } from "../routing/types";
import {
  SETTINGS_FORMAT_VERSION,
  SettingsVersionError,
  checkFormatVersion,
} from "../security/formatVersion";
/** Tier 2 (frozen 2026-09-27): only Daylight and Night Garden remain. */
export type ThemeId = "daylight" | "nightgarden";
export type FontScale = "compact" | "standard" | "large";
export type LanguageId = "en" | "pt" | "es";

interface Settings {
  /**
   * L1 — contrato de versionado. Cada escritura estampa format_version=1;
   * la lectura lo exige cuando está presente. Un fichero pre-versionado
   * (sin el campo) se acepta como v1 y se estampa en la próxima escritura.
   * Claves desconocidas se siguen tolerando (spread sobre defaults).
   */
  format_version?: unknown;
  activeModelId: Partial<Record<AssetKind, string>>;
  hidePromptIdeas?: boolean;
  personalityId?: PersonalityId;
  customSystemPrompt?: string;
  maxTokens?: number;
  hapticsEnabled?: boolean;
  voiceInputEnabled?: boolean;
  /** 0.1.79: permitir capturas de pantalla (FLAG_SECURE fuera). Default false. */
  screenCaptureAllowed?: boolean;
  /** Dictation only with the phone's on-device recognizer (default true). */
  voiceOnDeviceOnly?: boolean;
  /**
   * 0.1.125 (auditoría de la casa, E-1): fallos seguidos de Whisper en
   * este aparato y la versión de la app en que ocurrieron. Con 2 o más en
   * la misma versión, el dictado va directo al reconocedor de Android
   * (whisperSuspended); un éxito o una versión nueva lo reinician.
   */
  whisperFailures?: { count: number; appVersion: string };
  /**
   * 0.1.127 (etapa 3): decodificación especulativa con borrador (solo en
   * aparatos de 8 GiB o más; speculative.ts). Apagada por defecto.
   */
  speculativeEnabled?: boolean;
  readAloudEnabled?: boolean;
  /** 0.1.60: resumen diario de las 8:00. Opt-in (constitución §9). */
  dailySummaryEnabled?: boolean;
  autoSummarize?: boolean;
  historyTurnThreshold?: number;
  maxSavedSessions?: number;
  autoGenerateTitles?: boolean;
  deepResearchMode?: boolean;
  themeId?: ThemeId;
  fontScale?: FontScale;
  languageId?: LanguageId;
  // 0.1.111: routingPreset / modelRoleAssignments retired from the
  // store (audit §2.1: read in production, written by nothing). See
  // the note at getRoutingPreset.
  adaptiveRoutingEnabled?: boolean;
  /** Herramientas del agente que el usuario apagó. */
  disabledTools?: string[];
  /** 0.1.14: guía de usuario (onboarding visto, lecciones abiertas). */
  guideOnboardingDone?: boolean;
  guideVisited?: string[];
  /** 0.1.15: the user said "not now" to the P2P battery hint. */
  p2pBatteryHintDismissed?: boolean;
  /** 0.1.51: the hardware-vault offer on the main screen: "never" or snoozed until (epoch ms). */
  vaultOfferNever?: boolean;
  vaultOfferSnoozeUntil?: number;
  /** 0.1.55: country chosen on the Emergency tab (ISO 3166-1 alpha-2). */
  emergencyRegion?: string;
}

export interface MemorySettings {
  autoSummarize: boolean;
  historyTurnThreshold: number;
  maxSavedSessions: number;
  autoGenerateTitles: boolean;
}

export const DEFAULT_MEMORY_SETTINGS: MemorySettings = {
  autoSummarize: true,
  historyTurnThreshold: 6,
  maxSavedSessions: 10,
  autoGenerateTitles: true,
};

const SETTINGS_PATH = `${FileSystem.documentDirectory}settings.json`;
const DEFAULT_SETTINGS: Settings = { activeModelId: {} };
/**
 * Tope de salida por turno cuando el usuario no ha fijado el suyo.
 * 0.1.90 (familia 5, «que respondan lo mejor posible»): 512 → 1024.
 * Medido con el inventario del camino de respuesta: con 512, una
 * explicación desarrollada (tono Detallado) o un texto largo normal
 * llegaba al tope y se cerraba en la última frase completa — entera
 * en forma, corta en contenido — en los contextos habituales de los
 * modelos chicos (2048+). 1024 ya era un valor ofrecido en Ajustes
 * (MAX_TOKENS_OPTIONS); como tope no obliga a generar más: la parada
 * natural (EOS), la guarda de bucle y el cierre en frase completa
 * siguen mandando, y donde el espacio no llega manda el suelo
 * degradable de H-12, no este número. El coste es tiempo y batería
 * solo en los turnos que de verdad escriben largo.
 */
export const DEFAULT_MAX_TOKENS = 1024;
/** C2-2026-10-06: tope del prompt de sistema personalizado (~500 tokens). */
export const MAX_CUSTOM_SYSTEM_PROMPT_CHARS = 2000;

/** A copy of the defaults that shares no object with DEFAULT_SETTINGS. */
function freshDefaults(): Settings {
  return { ...DEFAULT_SETTINGS, activeModelId: {} };
}

// Auditoría completa 2026-10-31 (F3-10): marcador durable de
// «los ajustes se restablecieron solos». Vive junto a settings.json,
// lo escribe la lectura que degrada y lo consume una sola vez la
// pantalla principal. Borrarlo sin leerlo es imposible desde este
// módulo: takeSettingsRecoveryNotice es la única salida.
const RECOVERY_MARKER_PATH = `${FileSystem.documentDirectory}settings-recovered.json`;

async function noteSettingsRecovered(): Promise<void> {
  try {
    await FileSystem.writeAsStringAsync(
      RECOVERY_MARKER_PATH,
      JSON.stringify({ at: new Date().toISOString() }),
    );
  } catch {
    // Ni el marcador puede romper la lectura de ajustes.
  }
}

/**
 * Devuelve la fecha del restablecimiento silencioso y borra el
 * marcador (aviso de un solo uso), o null si no hubo ninguno.
 */
export async function takeSettingsRecoveryNotice(): Promise<string | null> {
  try {
    const info = await FileSystem.getInfoAsync(RECOVERY_MARKER_PATH);
    if (!info.exists) return null;
    const raw = JSON.parse(await FileSystem.readAsStringAsync(RECOVERY_MARKER_PATH));
    await FileSystem.deleteAsync(RECOVERY_MARKER_PATH, { idempotent: true });
    return typeof raw?.at === "string" ? raw.at : "";
  } catch {
    return null;
  }
}

async function readSettings(): Promise<Settings> {
  let raw: unknown;
  let sawFile = false;
  try {
    const info = await FileSystem.getInfoAsync(SETTINGS_PATH);
    if (!info.exists) return freshDefaults();
    sawFile = true;
    raw = JSON.parse(await FileSystem.readAsStringAsync(SETTINGS_PATH));
  } catch {
    // Fichero ilegible (JSON corrupto, E/S): degradar a defaults, como
    // antes. La versión se chequea FUERA de este try: un format_version
    // desconocido o más nuevo nunca degrada en silencio — falla cerrado
    // con SettingsVersionError.
    // Auditoría completa 2026-10-31 (F3-10): la degradación ya no es
    // muda. Los defaults cambian cosas de seguridad (una herramienta
    // apagada vuelve encendida), así que si el fichero EXISTÍA y no
    // se pudo leer, se deja un marcador durable que la pantalla
    // principal consume una sola vez para avisar al usuario.
    if (sawFile) await noteSettingsRecovered();
    return freshDefaults();
  }
  const parsed: Settings =
    typeof raw === "object" && raw !== null ? (raw as Settings) : { activeModelId: {} };
  if (parsed.format_version !== undefined) {
    checkFormatVersion({
      formatId: "settings.json",
      found: parsed.format_version,
      supportedMajor: SETTINGS_FORMAT_VERSION,
      ErrorClass: SettingsVersionError,
    });
  }
  // Claves desconocidas (p. ej. de un futuro) se toleran: spread sobre
  // defaults, solo la versión es exigida.
  // activeModelId is always a fresh object: it used to be DEFAULT_SETTINGS's
  // own object when the file was missing or lacked it, so setActiveModelId
  // mutated the defaults and a model chosen before "Clear all data" came back
  // in memory until the next restart.
  return { ...DEFAULT_SETTINGS, ...parsed, activeModelId: { ...(parsed.activeModelId ?? {}) } };
}

/**
 * Offensive audit (0.1.18): atomic write. writeAsStringAsync over the live
 * file could leave it half written if the app is killed mid-write; the next
 * read then fell back to defaults and silently re-enabled every tool the user
 * had switched off (Agent permissions), reset the language, etc. Now: write a
 * temp file, then rename over the old one. Without moveAsync (test fakes)
 * it writes in place as before.
 */
async function writeSettings(s: Settings): Promise<void> {
  const json = JSON.stringify({ ...s, format_version: SETTINGS_FORMAT_VERSION });
  let move: typeof FileSystem.moveAsync | undefined;
  try {
    move = typeof FileSystem.moveAsync === "function" ? FileSystem.moveAsync : undefined;
  } catch {
    move = undefined;
  }
  if (!move) {
    await FileSystem.writeAsStringAsync(SETTINGS_PATH, json);
    return;
  }
  const tmp = `${SETTINGS_PATH}.tmp`;
  await FileSystem.writeAsStringAsync(tmp, json);
  await move({ from: tmp, to: SETTINGS_PATH });
}

/**
 * Offensive audit (0.1.18): every change is read → modify → write, one at a
 * time. Before, two changes close together (typing the custom prompt, which
 * saves on every keystroke, while a tool is switched off, or the guide marks a
 * lesson) each read the old file and the last write erased the other change —
 * e.g. a tool the user had just disabled came back enabled.
 */
let settingsQueue: Promise<unknown> = Promise.resolve();
function mutateSettings(change: (s: Settings) => void): Promise<void> {
  const run = settingsQueue.then(async () => {
    const s = await readSettings();
    change(s);
    await writeSettings(s);
  });
  settingsQueue = run.catch(() => {});
  return run;
}

/** Deletes the settings file outright (used by appReset.ts) — next read falls back to defaults. */
export async function clearSettings(): Promise<void> {
  // Queued like every change, so a write already on its way can't recreate
  // the file right after the reset.
  const run = settingsQueue.then(async () => {
    // m-63: también el prompt que solo vivía en memoria.
    volatileCustomPrompt = null;
    await FileSystem.deleteAsync(SETTINGS_PATH, { idempotent: true });
    // También el marcador de recuperación (F3-10): si sobreviviera a
    // este borrado, el primer montaje mostraría el aviso «tus ajustes
    // estaban dañados» sobre un estado que no viene de ningún daño,
    // viene del borrado (revisión de la 0.1.67, F-REV-2).
    await FileSystem.deleteAsync(RECOVERY_MARKER_PATH, { idempotent: true });
    // También el ajuste privado cifrado (prompt personalizado).
    const km = await import("../privacy/keyManager").catch(() => null);
    await km?.writePrivateSetting(CUSTOM_PROMPT_KEY, null).catch(() => false);
  });
  settingsQueue = run.catch(() => {});
  return run;
}

/**
 * Auditoría completa 2026-10-31 (F2-03): ¿sigue guardado el prompt
 * privado? clearSettings lo borra sin comprobar el resultado (su
 * false se ignora), así que el borrado total lo verifica con esta
 * lectura cruda, sin el efecto lateral de migración de
 * getCustomSystemPrompt. Si la lectura no se puede hacer, devuelve
 * true: lo no comprobable se trata como superviviente (fail-closed).
 */
export async function customPromptStillStored(): Promise<boolean> {
  // m-63: el slot volátil también cuenta como «sigue guardado»
  // (fail-closed: el borrado total lo limpia en clearSettings).
  if (volatileCustomPrompt !== null && volatileCustomPrompt.length > 0) return true;
  try {
    const km = await import("../privacy/keyManager");
    const v = await km.readPrivateSetting(CUSTOM_PROMPT_KEY);
    return typeof v === "string" && v.length > 0;
  } catch {
    return true;
  }
}

/** The user's chosen model for this kind, or null to fall back to the default. */
export async function getActiveModelId(kind: AssetKind): Promise<string | null> {
  const s = await readSettings();
  return s.activeModelId[kind] ?? null;
}

export async function setActiveModelId(kind: AssetKind, id: string): Promise<void> {
  return mutateSettings((s) => {
    s.activeModelId[kind] = id;
  });
}

/** "Don't show again" preference for the prompt-ideas onboarding carousel. */
export async function getHidePromptIdeas(): Promise<boolean> {
  const s = await readSettings();
  return s.hidePromptIdeas ?? false;
}

export async function setHidePromptIdeas(hide: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.hidePromptIdeas = hide;
  });
}

export async function getPersonalityId(): Promise<PersonalityId> {
  const s = await readSettings();
  return s.personalityId ?? DEFAULT_PERSONALITY_ID;
}

export async function setPersonalityId(id: PersonalityId): Promise<void> {
  return mutateSettings((s) => {
    s.personalityId = id;
  });
}

/**
 * Blindaje 0.1.44: el prompt personalizado es texto del usuario, así que se
 * guarda cifrado en SecureStore y no en `settings.json` en claro.
 *
 * T-03 de la 0.1.99 (m-63): si SecureStore falla al escribir, el texto
 * caía al fichero EN CLARO y sin aviso — la ventana que el blindaje
 * vino a cerrar quedaba abierta justo cuando el Keystore fallaba.
 * Ahora un valor que no se pudo cifrar vive SOLO en memoria (el slot
 * volátil de abajo), con reintento de cifrado en cada lectura y cada
 * escritura; el fichero no lo recibe nunca. Precio declarado: si el
 * Keystore sigue caído y el proceso muere, ese valor no persistió —
 * es el coste correcto de no escribir en claro un texto que el
 * usuario escribió como privado. La migración del valor legado que
 * ya vivía en el fichero sigue intacta (getCustomSystemPrompt).
 */
const CUSTOM_PROMPT_KEY = "nido_private_custom_prompt";

/** Último prompt que no se pudo guardar cifrado; solo memoria. */
let volatileCustomPrompt: string | null = null;

async function privateStore() {
  return import("../privacy/keyManager");
}

export async function getCustomSystemPrompt(): Promise<string> {
  const km = await privateStore();
  if (volatileCustomPrompt !== null) {
    // m-63: hay un valor que solo vive en memoria porque el Keystore
    // falló al guardarlo. Es el valor vigente (el último que el
    // usuario escribió): se reintenta el cifrado y, si ahora sí, sale
    // de la memoria y queda en SecureStore.
    if (await km.writePrivateSetting(CUSTOM_PROMPT_KEY, volatileCustomPrompt)) {
      const value = volatileCustomPrompt;
      volatileCustomPrompt = null;
      return value;
    }
    return volatileCustomPrompt;
  }
  const secure = await km.readPrivateSetting(CUSTOM_PROMPT_KEY);
  if (typeof secure === "string") return secure;
  const s = await readSettings();
  const legacy = s.customSystemPrompt ?? "";
  if (secure === null && legacy) {
    // Migración: mover el valor viejo del archivo a SecureStore y quitarlo
    // del archivo solo si la escritura cifrada funcionó.
    if (await km.writePrivateSetting(CUSTOM_PROMPT_KEY, legacy)) {
      await mutateSettings((x) => {
        delete x.customSystemPrompt;
      }).catch(() => {});
    }
  }
  return legacy;
}

export async function setCustomSystemPrompt(prompt: string): Promise<void> {
  // C2-2026-10-06: cap para que un prompt personalizado gigante no rompa el
  // presupuesto de contexto del modelo.
  const value = (prompt ?? "").slice(0, MAX_CUSTOM_SYSTEM_PROMPT_CHARS);
  // En la misma cola que el resto de cambios: se guarda en cada tecla, y dos
  // escrituras seguidas no deben poder llegar al revés.
  const run = settingsQueue.then(async () => {
    const km = await privateStore();
    const secured = await km.writePrivateSetting(CUSTOM_PROMPT_KEY, value);
    // m-63: cifrado o memoria, nunca el fichero en claro. El campo
    // legado sale del fichero en ambos caminos: si se cifró, porque
    // ya vive en SecureStore; si no, porque el valor vigente es el
    // volátil y el viejo no debe quedar escrito en claro.
    volatileCustomPrompt = secured ? null : value;
    const s = await readSettings();
    delete s.customSystemPrompt;
    await writeSettings(s);
  });
  settingsQueue = run.catch(() => {});
  return run;
}

export async function getMaxTokens(): Promise<number> {
  const s = await readSettings();
  return s.maxTokens ?? DEFAULT_MAX_TOKENS;
}

export async function setMaxTokens(maxTokens: number): Promise<void> {
  return mutateSettings((s) => {
    // m-32 (T-10, 0.1.99): el setter persistía cualquier número tal
    // cual (un -5 o un 1e9 llegaban al fichero y de ahí al tope de la
    // generación). La UI solo ofrece 256–2048 (MAX_TOKENS_OPTIONS en
    // constants/personalities; el rango se repite aquí para no crear
    // un ciclo de imports): fuera de rango se recorta al extremo y un
    // valor no finito cae al defecto.
    s.maxTokens = !Number.isFinite(maxTokens)
      ? DEFAULT_MAX_TOKENS
      : Math.min(2048, Math.max(256, Math.round(maxTokens)));
  });
}

export async function getHapticsEnabled(): Promise<boolean> {
  const s = await readSettings();
  return s.hapticsEnabled ?? true;
}

export async function setHapticsEnabled(enabled: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.hapticsEnabled = enabled;
  });
}

/** Whether the chat shows the microphone button. */
export async function getScreenCaptureAllowed(): Promise<boolean> {
  const s = await readSettings();
  return s.screenCaptureAllowed === true;
}

export async function setScreenCaptureAllowedSetting(allowed: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.screenCaptureAllowed = allowed;
  });
}

export async function getVoiceInputEnabled(): Promise<boolean> {
  const s = await readSettings();
  return s.voiceInputEnabled ?? true;
}

export async function setVoiceInputEnabled(enabled: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.voiceInputEnabled = enabled;
  });
}

/**
 * Auditoría 2026-10-29 (y lección de Briar: un solo canal fuera del
 * perímetro rompe la promesa entera): el dictado solo usa el reconocedor que
 * funciona EN el teléfono. El servicio del sistema puede mandar el audio a
 * internet; usarlo es una decisión de la persona. Default true.
 */
export async function getVoiceOnDeviceOnly(): Promise<boolean> {
  const s = await readSettings();
  return s.voiceOnDeviceOnly ?? true;
}

export async function setVoiceOnDeviceOnly(onDeviceOnly: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.voiceOnDeviceOnly = onDeviceOnly;
  });
}

/** 0.1.127: decodificación especulativa (por defecto apagada). */
export async function getSpeculativeEnabled(): Promise<boolean> {
  const s = await readSettings();
  return s.speculativeEnabled ?? false;
}

export async function setSpeculativeEnabled(enabled: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.speculativeEnabled = enabled;
  });
}

/** 0.1.125: fallos seguidos de Whisper (ver whisperFailures). */
export async function getWhisperFailures(): Promise<{ count: number; appVersion: string } | null> {
  const s = await readSettings();
  return s.whisperFailures ?? null;
}

export async function setWhisperFailures(record: { count: number; appVersion: string } | null): Promise<void> {
  return mutateSettings((s) => {
    if (record) s.whisperFailures = record;
    else delete s.whisperFailures;
  });
}

/** Whether NIDO reads its answers aloud (offline system TTS). Default off. */
export async function getReadAloudEnabled(): Promise<boolean> {
  const s = await readSettings();
  return s.readAloudEnabled ?? false;
}

export async function setReadAloudEnabled(enabled: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.readAloudEnabled = enabled;
  });
}

/**
 * 0.1.60: el resumen diario de las 8:00 es opcional y viene apagado. Antes
 * se programaba solo en cuanto había permiso de notificaciones; la
 * constitución de NIDO (§9) dice que las notificaciones son las que la
 * persona pide.
 */
export async function getDailySummaryEnabled(): Promise<boolean> {
  const s = await readSettings();
  return s.dailySummaryEnabled ?? false;
}

export async function setDailySummaryEnabled(enabled: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.dailySummaryEnabled = enabled;
  });
}

export async function getMemorySettings(): Promise<MemorySettings> {
  const s = await readSettings();
  return {
    autoSummarize: s.autoSummarize ?? DEFAULT_MEMORY_SETTINGS.autoSummarize,
    historyTurnThreshold: s.historyTurnThreshold ?? DEFAULT_MEMORY_SETTINGS.historyTurnThreshold,
    maxSavedSessions: s.maxSavedSessions ?? DEFAULT_MEMORY_SETTINGS.maxSavedSessions,
    autoGenerateTitles: s.autoGenerateTitles ?? DEFAULT_MEMORY_SETTINGS.autoGenerateTitles,
  };
}

export async function setMemorySettings(patch: Partial<MemorySettings>): Promise<void> {
  return mutateSettings((s) => {
    Object.assign(s, patch);
  });
}

/**
 * "Deep Research Mode" — a sequential multi-pass pipeline over the same
 * single model (decompose -> research sub-questions -> synthesize), not
 * multiple models running concurrently. See src/services/orchestrator.ts.
 */
export async function getDeepResearchMode(): Promise<boolean> {
  const s = await readSettings();
  return s.deepResearchMode ?? false;
}

export async function setDeepResearchMode(enabled: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.deepResearchMode = enabled;
  });
}

export async function getThemeId(): Promise<ThemeId> {
  const s = await readSettings();
  // Tier 2 (2026-09-27): Daylight is the primary visual reference. Fresh
  // installs start here; a persisted choice always wins. Pre-Tier-2 terminal
  // theme ids (midnight/amber/frontier) migrate to Night Garden so dark-mode
  // users keep a dark theme.
  const stored = s.themeId as string | undefined;
  if (stored === "midnight" || stored === "amber" || stored === "frontier") {
    return "nightgarden";
  }
  return (stored as ThemeId) ?? "daylight";
}

export async function setThemeId(theme: ThemeId): Promise<void> {
  return mutateSettings((s) => {
    s.themeId = theme;
  });
}

export async function getFontScale(): Promise<FontScale> {
  const s = await readSettings();
  return s.fontScale ?? "standard";
}

export async function setFontScale(scale: FontScale): Promise<void> {
  return mutateSettings((s) => {
    s.fontScale = scale;
  });
}

/**
 * Language used when the user hasn't picked one explicitly.
 * H7-2026-10-06: detect the device locale via Intl (no native dependency);
 * default to Spanish on es-* devices, Portuguese on pt-*, English otherwise.
 * The user can still override via Settings → Language (persisted).
 */
export function deviceDefaultLanguage(): LanguageId {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
    if (locale.startsWith("es")) return "es";
    if (locale.startsWith("pt")) return "pt";
  } catch {
    // Intl unavailable: fall through to English default.
  }
  return "en";
}

/** Country code from the device locale ("es-CL" → "CL"), or null. */
export function deviceRegion(): string | null {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    const m = /[-_]([A-Za-z]{2})(?:$|[-_])/.exec(locale);
    return m ? m[1].toUpperCase() : null;
  } catch {
    return null;
  }
}

/** 0.1.55: the Emergency tab's country; the device's region until the user picks one. */
export async function getEmergencyRegion(): Promise<string | null> {
  const s = await readSettings();
  return s.emergencyRegion ?? deviceRegion();
}

export async function setEmergencyRegion(code: string): Promise<void> {
  if (!/^[A-Z]{2}$/.test(code)) return;
  return mutateSettings((s) => {
    s.emergencyRegion = code;
  });
}

export async function getLanguageId(): Promise<LanguageId> {
  const s = await readSettings();
  return s.languageId ?? deviceDefaultLanguage();
}

export async function setLanguageId(language: LanguageId): Promise<void> {
  return mutateSettings((s) => {
    s.languageId = language;
  });
}

/**
 * The routing preset every install runs with. Read in production by
 * `runAdaptiveChat` (Phase 9, only when the separate
 * `adaptiveRoutingEnabled` flag is on) and by the evaluation surfaces.
 *
 * `"balanced"` (not `"simple"`) for real-device Phase 9 testing:
 * `"simple"` only ever declares a `general` role slot (see
 * routing/profiles.ts's PRESET_DEFINITIONS), so with it, turning on
 * Adaptive Routing alone would never actually exercise any model
 * switching, just silently resolve to the same single model every
 * time. `"balanced"` is the smallest preset that unlocks the `fast`
 * role, without inventing a new preset or touching the routing rules
 * themselves (router.ts/classify.ts/profiles.ts are unchanged).
 *
 * 0.1.111 (professional audit of 0.1.110, §2.1): this used to be a
 * persisted setting (`routingPreset` / `modelRoleAssignments`, with
 * `setRoutingPreset` / `setModelRoleAssignment` as writers). The
 * audit's caller census found NO writer anywhere: no screen and no
 * code path ever set them, so every install always ran on these
 * defaults while the store pretended they were configurable. The
 * persisted fields and their setters are retired; the getters keep
 * their exact production values as constants, so behavior is
 * unchanged by construction. A stale key in an older settings.json
 * is inert (nothing reads it). If a preset picker is ever built, it
 * re-adds a writer against these same getters; the routing engine's
 * preset/role inputs (and their tests) are untouched.
 */
export async function getRoutingPreset(): Promise<RoutingPreset> {
  return "balanced";
}

export async function getModelRoleAssignments(): Promise<Partial<Record<ModelRole, string>>> {
  return {};
}

/**
 * Phase 9 (docs/ADAPTIVE_ROUTING.md) — wires planRoute()/executeRoutingPlan()
 * into ordinary chat (Deep Research Mode is unaffected either way, see
 * src/services/orchestrator.ts). Off by default: a real, reversible
 * feature flag, not a default-on behavior change, until real-device
 * testing passes. ChatScreen.tsx falls back to the existing fixed-active-
 * model path whenever this is off OR whenever the adaptive path throws for
 * any reason — a routing failure must never leave the user without a
 * response.
 */
export async function getAdaptiveRoutingEnabled(): Promise<boolean> {
  const s = await readSettings();
  return s.adaptiveRoutingEnabled ?? true;
}

export async function setAdaptiveRoutingEnabled(enabled: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.adaptiveRoutingEnabled = enabled;
  });
}

/** Herramientas del agente que el usuario apagó (permisos del agente). */
export async function getDisabledToolNames(): Promise<string[]> {
  const s = await readSettings();
  return Array.isArray(s.disabledTools)
    ? s.disabledTools.filter((n): n is string => typeof n === "string")
    : [];
}

export async function setDisabledToolNames(names: string[]): Promise<void> {
  return mutateSettings((s) => {
    s.disabledTools = [...new Set(names)].sort();
  });
}

// ------------------------------------------------------------ guía (0.1.14)

/** Whether the 3-screen onboarding was already shown (or skipped). */
export async function getGuideOnboardingDone(): Promise<boolean> {
  const s = await readSettings();
  return s.guideOnboardingDone === true;
}

export async function setGuideOnboardingDone(done = true): Promise<void> {
  return mutateSettings((s) => {
    s.guideOnboardingDone = done;
  });
}

/** Lessons the user opened ("module.lesson"). Losing it is harmless. */
export async function getGuideVisited(): Promise<string[]> {
  const s = await readSettings();
  return Array.isArray(s.guideVisited) ? s.guideVisited.filter((x) => typeof x === "string") : [];
}

export async function markGuideVisited(id: string): Promise<void> {
  return mutateSettings((s) => {
    const list = Array.isArray(s.guideVisited) ? s.guideVisited : [];
    if (list.includes(id)) return;
    s.guideVisited = [...list, id].slice(-200);
  });
}

/** 0.1.51: ¿toca ofrecer la protección por hardware en la pantalla principal? */
export async function getVaultOfferState(): Promise<{ never: boolean; snoozeUntil: number }> {
  const s = await readSettings();
  return { never: s.vaultOfferNever === true, snoozeUntil: Number(s.vaultOfferSnoozeUntil ?? 0) || 0 };
}

export async function snoozeVaultOffer(untilMs: number): Promise<void> {
  return mutateSettings((s) => {
    s.vaultOfferSnoozeUntil = untilMs;
  });
}

export async function neverOfferVault(): Promise<void> {
  return mutateSettings((s) => {
    s.vaultOfferNever = true;
  });
}

export async function getP2PBatteryHintDismissed(): Promise<boolean> {
  const s = await readSettings();
  return s.p2pBatteryHintDismissed === true;
}

export async function setP2PBatteryHintDismissed(dismissed: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.p2pBatteryHintDismissed = dismissed;
  });
}
