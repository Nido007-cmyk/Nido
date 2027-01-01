/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import * as FileSystem from "expo-file-system/legacy";
import { readLook, type MascotLook } from "../mascot/look";
import { AssetKind } from "./manifest";
import { DEFAULT_CREATIVITY, isCreativity, type Creativity } from "./creativity";
import { PersonalityId, DEFAULT_PERSONALITY_ID } from "../constants/personalities";
import { ModelRole, RoutingPreset } from "../routing/types";
import {
  SETTINGS_FORMAT_VERSION,
  SettingsVersionError,
  checkFormatVersion,
} from "../security/formatVersion";
import { noteToolPermissionsBlockKind } from "../agent/tools/toolPermissions";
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
  /** 0.1.157: ya se ofreció permitir las alarmas exactas (src/notify/exactAlarms.ts). */
  exactAlarmsOffered?: boolean;
  personalityId?: PersonalityId;
  customSystemPrompt?: string;
  maxTokens?: number;
  /** 2026-12-24 (idea de BOAR #169): cuánto se suelta NIDO al charlar sin fuentes. */
  chatCreativity?: string;
  /** Hilos medidos en este teléfono, por modelo y procesador (inference/threadTuning.ts). */
  tunedThreads?: Record<string, number>;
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
   * VN-13 (auditoría del 23 dic): modelos de dictado que en este aparato
   * pasaron del tope de tiempo, en esta versión de la app. Se dejan de lado
   * mientras haya otro descargado; no cuentan como fallo de Whisper.
   */
  whisperSlow?: { ids: string[]; appVersion: string };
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
  themeId?: ThemePref;
  /** Cómo viste la mascota (src/mascot/look.ts). Sin él, la oficial. */
  mascotLook?: MascotLook;
  /** 2026-12-23: esconder a NIDO en toda la app (Ajustes › Tu mascota). Sin él, se ve. */
  mascotHidden?: boolean;
  fontScale?: FontScale;
  languageId?: LanguageId;
  // 0.1.111: routingPreset / modelRoleAssignments retired from the
  // store (audit §2.1: read in production, written by nothing). See
  // the note at getRoutingPreset.
  adaptiveRoutingEnabled?: boolean;
  /** Herramientas del agente que el usuario apagó. */
  disabledTools?: string[];
  /**
   * 0.1.141 (decisión del dueño, misma regla que H-10): los ajustes
   * estaban dañados y volvieron a los de fábrica, así que no se sabe qué
   * herramientas había apagado el usuario. Mientras esté puesto,
   * getDisabledToolNames falla y todas las herramientas quedan apagadas;
   * solo setDisabledToolNames (una lista que el usuario confirma) lo
   * quita. Viaja dentro del fichero: una mutación de otro ajuste tras la
   * degradación lo deja escrito, no lo borra.
   */
  disabledToolsUnconfirmed?: boolean;
  /** 0.1.14: guía de usuario (onboarding visto, lecciones abiertas). */
  guideOnboardingDone?: boolean;
  /**
   * Cierre Play (tanda 2): el usuario aceptó las condiciones del relevo
   * entre amigos (tarjeta de términos dentro de la pantalla NIDO, puerta
   * de la política de contenido entre usuarios). Sin aceptación no se
   * puede emparejar, conectar ni enviar por el relevo.
   */
  p2pTermsAccepted?: boolean;
  guideVisited?: string[];
  /** 0.1.15: the user said "not now" to the P2P battery hint. */
  p2pBatteryHintDismissed?: boolean;
  /** La última versión de NIDO que dijo el fichero firmado, y la que la persona descartó. */
  versionNotice?: { latest?: { latestAppVersion: string; tag: string }; dismissed?: string };
  /** 0.1.51: the hardware-vault offer on the main screen: "never" or snoozed until (epoch ms). */
  vaultOfferNever?: boolean;
  vaultOfferSnoozeUntil?: number;
  /** 0.1.55: country chosen on the Emergency tab (ISO 3166-1 alpha-2). */
  emergencyRegion?: string;
  /** 0.1.157: sin PIN ni huella en el teléfono, la persona ya eligió «Continuar sin puerta». */
  noGateAccepted?: boolean;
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

/**
 * 0.1.141: los defaults que sirve una lectura DEGRADADA (había fichero y
 * no se pudo leer). Igual que freshDefaults, pero la lista de
 * herramientas apagadas queda sin confirmar: los defaults la dejarían
 * vacía, es decir, todas encendidas (decisión del dueño: falla cerrado).
 */
function degradedDefaults(): Settings {
  return { ...freshDefaults(), disabledToolsUnconfirmed: true };
}

/**
 * Los ajustes se dañaron y la lista de herramientas apagadas se perdió.
 * La lanza getDisabledToolNames; la carga del arranque la trata como
 * lista ilegible (todas apagadas) y Ajustes ofrece empezar con todas
 * apagadas para que el usuario encienda las que quiera.
 */
export class DisabledToolsUnconfirmedError extends Error {
  constructor() {
    super("Los ajustes se dañaron y la lista de herramientas apagadas se perdió; hay que confirmarla.");
    this.name = "DisabledToolsUnconfirmedError";
  }
}

/**
 * H-1 (auditoría de Claude sobre la 0.1.141): la lectura de ajustes
 * murió por un fallo pasajero de E/S, sin llegar a juzgar el fichero.
 * Una mutación en ese estado escribiría los defaults degradados encima
 * de un fichero que puede estar sano, así que la mutación se aborta
 * con este error y no se escribe nada. No es un daño: es un «ahora no
 * se pudo», y quien llamó decide si lo reintenta.
 */
export class SettingsIoError extends Error {
  constructor() {
    super("Los ajustes no se pudieron leer por un fallo pasajero de lectura; el cambio no se guardó para no pisar el fichero.");
    this.name = "SettingsIoError";
  }
}

/**
 * L-27 del lote de la casa (gemela de N-1 de PC): los
 * accesores servían el valor guardado sin validar
 * contra su dominio, y un fichero con un valor fuera
 * de dominio (corrupción parcial que sobrevive como
 * JSON válido, o un dominio cambiado por una versión
 * futura con vuelta atrás) llegaba verbatim a los
 * consumidores con el tipo mentido: el tope de
 * generación del turno, el idioma del dictado y del
 * OCR, la poda de sesiones (con «muchos», slice(0,
 * NaN) borraba todas las sesiones guardadas). El
 * saneamiento vive en los accesores, al servir: lo
 * válido pasa intacto; lo inválido cae al defecto que
 * el accesor ya sirve cuando el campo falta; el
 * fichero no se toca y ningún paso entra en
 * SETTINGS_MIGRATIONS (un paso transformaría una
 * forma conocida; esta clase es cualquier valor fuera
 * de dominio, y reescribirlo destruiría el ajuste en
 * la vuelta atrás). Las listas de dominio se repiten
 * junto a su accesor con un comentario que nombra su
 * fuente, en la forma de la casa (como setMaxTokens
 * repite su rango desde m-32 para no crear un ciclo
 * de imports).
 */
function enumOr<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function cappedOr(value: unknown, ok: (n: number) => boolean, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && ok(value) ? value : fallback;
}

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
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

// S16: el marcador durable de «los ajustes son de una versión
// más nueva». La lectura con un format_version que este lector
// no soporta ya no lanza a ninguna parte (no había ni una
// pantalla que lo explicara): degrada como la de un fichero
// dañado, sin tocar el fichero, y este marcador es como la
// pantalla principal se entera y puede ofrecer el restablecimiento.
const VERSION_MARKER_PATH = `${FileSystem.documentDirectory}settings-version.json`;

async function noteSettingsVersionMismatch(found: unknown): Promise<void> {
  try {
    await FileSystem.writeAsStringAsync(
      VERSION_MARKER_PATH,
      JSON.stringify({ found: found ?? null, supported: SETTINGS_FORMAT_VERSION, at: new Date().toISOString() }),
    );
  } catch {
    // Ni el marcador puede romper la lectura de ajustes.
  }
}

/**
 * Devuelve la versión encontrada que este lector no soporta y
 * borra el marcador (aviso de un solo uso), o null si no hubo
 * ninguna lectura así.
 */
export async function takeSettingsVersionNotice(): Promise<{ found: unknown; supported: number } | null> {
  try {
    const info = await FileSystem.getInfoAsync(VERSION_MARKER_PATH);
    if (!info.exists) return null;
    const raw = JSON.parse(await FileSystem.readAsStringAsync(VERSION_MARKER_PATH));
    await FileSystem.deleteAsync(VERSION_MARKER_PATH, { idempotent: true });
    return { found: raw?.found ?? null, supported: typeof raw?.supported === "number" ? raw.supported : SETTINGS_FORMAT_VERSION };
  } catch {
    return null;
  }
}

/**
 * L-11 del lote de la casa (#117, adopción BOAR 2.1.0):
 * la cadena de migración de settings.json. La costura
 * vive dentro de readSettings, el único sitio por el
 * que pasa toda lectura de este árbol, así que un paso
 * corre antes de la primera lectura servida por
 * construcción. La forma es la de PC con los diseños
 * que esta partida hereda de su auditoría profunda:
 * G-1 la foto profunda de restauración, G-2 la
 * escritura de vuelta que no rompe la lectura, G-3 la
 * escritura de vuelta re-validada bajo la cola, G-4 el
 * diagnóstico asentado una vez y G-5 la declaración
 * restartEffectNoteKey como contrato de admisión.
 * La migración suelta de temas (los ids viejos que
 * pasan a Night Garden dentro de su setter) queda
 * nombrada como deuda de forma en la prep de esta
 * partida: migra un valor cosmético al escribirlo,
 * nunca sirve un valor viejo, y esta cadena no la
 * absorbe hoy.
 */
export interface SettingsMigrationStep {
  id: string;
  /**
   * G-5: la declaración de efecto diferido del paso.
   * Una clave de letra (i18n) que nombra el aviso de
   * «esto surte efecto al reiniciar», o null cuando el
   * paso no mueve ningún ajuste con efecto diferido.
   * Obligatoria: un paso sin ella no entra en la
   * cadena (ni se le consulta), como la versión no
   * soportada no consulta la cadena.
   */
  restartEffectNoteKey: string | null;
  recognizes: (
    parsed: Record<string, unknown>,
    context: SettingsMigrationContext,
  ) => boolean;
  apply: (
    parsed: Record<string, unknown>,
    context: SettingsMigrationContext,
  ) => boolean;
}

/**
 * El contexto de un paso: SOLO la existencia del
 * fichero, de la misma comprobación que la lectura ya
 * hace. Ningún paso puede recibir ni derivar otra
 * señal (ni «sin modelo», ni «sin idioma»): el
 * contexto no la trae (la guarda de f090410e de BOAR:
 * su «fresco» por proxy despojó instalaciones viejas).
 */
export interface SettingsMigrationContext {
  fileExisted: boolean;
}

/**
 * La cadena nace con CERO pasos: esta tanda construye
 * la costura y sus guardas, no una migración
 * inventada. Cada paso futuro se añade a este
 * registro en la tanda que lo necesite.
 */
export const SETTINGS_MIGRATIONS: SettingsMigrationStep[] = [];

/** El registro de diagnóstico de la cadena, en memoria. */
const migrationDiagnostics: string[] = [];

/** Los fallos de pasos que la cadena ha aislado, en orden. */
export function settingsMigrationDiagnostics(): readonly string[] {
  return [...migrationDiagnostics];
}

/**
 * G-4: asienta una entrada de diagnóstico UNA vez. La
 * cadena corre en cada lectura, así que un paso roto
 * reintenta en cada una; sin deduplicar, el registro
 * crecía con una entrada idéntica por lectura, sin
 * tope. Deduplicar por la cadena entera deduplica por
 * paso y tipo de fallo: el registro crece como mucho
 * una entrada por paso y tipo.
 */
function noteMigrationDiagnostic(entry: string): void {
  if (!migrationDiagnostics.includes(entry)) migrationDiagnostics.push(entry);
}

/**
 * Corre la cadena sobre el objeto parseado, en orden
 * de registro. Idempotente por la disciplina de los
 * pasos: un paso solo actúa sobre la forma que
 * reconoce, y la forma que deja ya no es la que
 * reconoce. Un paso que lanza se aísla donde ocurre:
 * el objeto se restaura a su foto previa al paso, el
 * fallo queda en el diagnóstico y la cadena sigue con
 * el objeto sin ese paso (y se reintentará en la
 * próxima lectura, porque sin escritura de vuelta
 * nada quedó asentado).
 */
export function runSettingsMigrations(
  parsed: Record<string, unknown>,
  context: SettingsMigrationContext,
): { touched: boolean } {
  let touched = false;
  for (const step of SETTINGS_MIGRATIONS) {
    // G-5: un paso sin su declaración de efecto
    // diferido — la propiedad ausente, o con un valor
    // que no sea cadena ni null — no entra: no se le
    // consulta siquiera, y su no admisión queda
    // asentada una vez (G-4).
    if (typeof step.restartEffectNoteKey !== "string" && step.restartEffectNoteKey !== null) {
      noteMigrationDiagnostic(
        `settings-migration ${step.id}: sin declaración de efecto diferido; paso no admitido`,
      );
      continue;
    }
    let recognized = false;
    try {
      recognized = step.recognizes(parsed, context);
    } catch {
      noteMigrationDiagnostic(`settings-migration ${step.id}: recognizes lanzó; paso saltado`);
      continue;
    }
    if (!recognized) continue;
    // G-1: la foto es PROFUNDA. Una copia superficial
    // compartía los valores anidados con el original,
    // así que un paso que mutaba un array o un objeto
    // y después lanzaba dejaba su mutación fantasma en
    // lo servido (y en el fichero, si otro paso
    // tocaba). El objeto es dato de fichero (viene de
    // JSON.parse: sin funciones ni referencias vivas),
    // así que el clon es exacto.
    const snapshot = structuredClone(parsed);
    try {
      if (step.apply(parsed, context)) touched = true;
    } catch {
      for (const k of Object.keys(parsed)) delete parsed[k];
      Object.assign(parsed, snapshot);
      noteMigrationDiagnostic(
        `settings-migration ${step.id}: apply lanzó; objeto restaurado sin el paso`,
      );
    }
  }
  return { touched };
}

/**
 * La salud de una lectura de ajustes (H-1, auditoría de Claude sobre
 * la 0.1.141): «ok» si el fichero se leyó y se juzgó, o no había
 * fichero; «io» si la lectura murió ANTES de juzgar el contenido (la
 * comprobación de existencia o la lectura lanzaron: el fichero puede
 * estar sano); «corrupt» si el contenido se leyó y no es un ajustes
 * (JSON roto o no-objeto). La distinción manda en dos sitios: el
 * marcador de «dañados» solo se escribe con «corrupt» (con «io», el
 * aviso afirmaría un daño que no se sabe si existe), y una mutación
 * con «io» aborta sin escribir (mutateSettings), porque escribir los
 * defaults degradados encima de un fichero sano lo destruiría.
 */
type SettingsReadHealth = "ok" | "io" | "corrupt" | "version";

interface SettingsReadResult {
  settings: Settings;
  health: SettingsReadHealth;
}

async function readSettingsDetailed(): Promise<SettingsReadResult> {
  // L-24 (la mitad móvil de G-6) sigue mandando en la forma: la
  // cabeza distingue las suertes de la lectura y ninguna degradación
  // queda muda en lo servido (siempre defaults degradados, falla
  // cerrado). Lo que H-1 cambia es el rastro y la escritura: antes la
  // muerte de la comprobación dejaba el marcador de «dañados» (L-24)
  // porque su peligro era que una mutación posterior sobrescribiera
  // un fichero real sin rastro; ese peligro queda cerrado ahora de
  // forma más fuerte, porque la mutación con salud «io» aborta sin
  // escribir. Sin ese peligro, el marcador sobra en ese caso: el
  // fichero no se juzgó y el aviso de daño sería falso.
  let info: { exists: boolean };
  try {
    info = await FileSystem.getInfoAsync(SETTINGS_PATH);
  } catch {
    return { settings: degradedDefaults(), health: "io" };
  }
  if (!info.exists) return { settings: freshDefaults(), health: "ok" };
  const sawFile = true;
  let text: string;
  try {
    text = await FileSystem.readAsStringAsync(SETTINGS_PATH);
  } catch {
    // La lectura murió sin juzgar el contenido: «io», como la
    // comprobación de existencia. (La versión se chequea FUERA de
    // estos try: un format_version desconocido o más nuevo nunca
    // degrada en silencio — falla cerrado con SettingsVersionError.)
    return { settings: degradedDefaults(), health: "io" };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    // Fichero ilegible de verdad (JSON corrupto): degradar a
    // defaults, como antes.
    // Auditoría completa 2026-10-31 (F3-10): la degradación ya no es
    // muda. Los defaults cambian cosas de seguridad (una herramienta
    // apagada vuelve encendida), así que si el fichero EXISTÍA y su
    // contenido no sirve, se deja un marcador durable que la pantalla
    // principal consume una sola vez para avisar al usuario.
    await noteSettingsRecovered();
    return { settings: degradedDefaults(), health: "corrupt" };
  }
  // G-6: lo que no sea un objeto plano (null, un número,
  // un array) degrada como el JSON ilegible a efectos del
  // marcador, y sin correr la cadena de migración, como
  // aquella vía. Desaparece el objeto sustituto silencioso
  // de antes (y el array que se servía esparcido por
  // índices sobre los defaults).
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    await noteSettingsRecovered();
    return { settings: degradedDefaults(), health: "corrupt" };
  }
  const parsed = raw as Settings;
  if (parsed.format_version !== undefined) {
    try {
      checkFormatVersion({
        formatId: "settings.json",
        found: parsed.format_version,
        supportedMajor: SETTINGS_FORMAT_VERSION,
        ErrorClass: SettingsVersionError,
      });
    } catch {
      // S16: un format_version que este lector no soporta (el de
      // una versión más nueva de la app, típicamente) lanzaba
      // SettingsVersionError en CADA lectura, sin ninguna pantalla
      // que lo explicara ni ofreciera salida: la app moría al
      // arrancar para siempre. Ahora degrada como el fichero
      // dañado (defaults seguros, sin tocar el fichero: una
      // versión más nueva lo sigue pudiendo leer) y deja el
      // marcador de versión para que la pantalla lo explique y
      // ofrezca el restablecimiento. La cadena de migración no
      // corre: el formato no es de este lector.
      await noteSettingsVersionMismatch(parsed.format_version);
      return { settings: degradedDefaults(), health: "version" };
    }
  }
  // L-11 (#117): la cadena de migración corre AQUÍ,
  // tras el chequeo de versión y antes de componer lo
  // servido. Como toda lectura del árbol pasa por
  // readSettings y todo accesor lee a través de ella,
  // la migración corre antes de la primera lectura
  // servida por construcción. Con el fichero ilegible
  // la cadena no corre: esa lectura ya volvió por la
  // degradación de arriba, sin escribir nada.
  // G-3: la foto previa a la cadena, en su forma
  // serializada (el objeto es dato JSON: la
  // comparación es exacta). La escritura de vuelta de
  // fuera de la cola se re-valida contra ella.
  const preMigrationJson = JSON.stringify(parsed);
  const migration = runSettingsMigrations(parsed as unknown as Record<string, unknown>, {
    fileExisted: sawFile,
  });
  // Claves desconocidas (p. ej. de un futuro) se toleran: spread sobre
  // defaults, solo la versión es exigida.
  // activeModelId is always a fresh object: it used to be DEFAULT_SETTINGS's
  // own object when the file was missing or lacked it, so setActiveModelId
  // mutated the defaults and a model chosen before "Clear all data" came back
  // in memory until the next restart.
  const served: Settings = {
    ...DEFAULT_SETTINGS,
    ...parsed,
    activeModelId: { ...(parsed.activeModelId ?? {}) },
  };
  if (migration.touched) {
    // La escritura de vuelta, solo si un paso tocó el
    // objeto: la de siempre (atómica, con su estampa
    // de versión), directa y no por mutateSettings
    // (esta lectura corre también dentro de su cola:
    // encolarla otra vez sería un abrazo mortal). Sin
    // pasos o sin cambios, cero escrituras nuevas:
    // leer nunca escribe. Si esta escritura fallara,
    // lo servido ya va migrado en memoria y la cadena,
    // idempotente, re-correrá en la próxima lectura —
    // la envuelta de writeBackSettings es quien hace
    // verdad esta frase (G-2).
    // G-3: si esta lectura corre DENTRO de una tarea
    // de la cola (una mutación), la cola ya serializa
    // y la foto acaba de leerse dentro de ella: la
    // escritura es directa. Fuera de la cola, la
    // escritura se re-valida dentro de ella antes de
    // asentar, para no pisar una mutación que haya
    // asentado mientras la cadena corría.
    if (settingsQueueDepth > 0) {
      await writeBackSettings(served);
    } else {
      await revalidateMigrationWriteBack(served, preMigrationJson);
    }
  }
  return { settings: served, health: "ok" };
}

async function readSettings(): Promise<Settings> {
  return (await readSettingsDetailed()).settings;
}

/**
 * G-2: la escritura de vuelta de la migración,
 * envuelta. Si escribir lo migrado falla (el
 * movimiento del temporal muere a mitad, un E/S), la
 * lectura NO se rompe: sirve lo migrado en memoria, el
 * fallo queda asentado en el diagnóstico una vez
 * (G-4) y, como nada quedó asentado en el fichero, la
 * cadena re-correrá entera en la próxima lectura. Es
 * la única vía de escritura de vuelta: también la de
 * la re-validación bajo la cola de G-3 pasa por aquí.
 */
async function writeBackSettings(served: Settings): Promise<void> {
  try {
    await writeSettings(served);
  } catch {
    noteMigrationDiagnostic(
      "settings-migration: la escritura de vuelta falló; lo servido va migrado y la cadena re-correrá en la próxima lectura",
    );
  }
}

/**
 * G-3: la escritura de vuelta de una lectura que
 * corre FUERA de la cola se re-valida dentro de ella.
 * La foto de la lectura puede nacer vieja: mientras
 * la cadena corría, una mutación pudo asentar su
 * cambio, y escribir la foto tal cual lo pisaba. La
 * tarea encolada re-lee el fichero crudo y decide: si
 * nadie se movió (su forma serializada es la foto
 * previa a la cadena), escribe lo servido por la
 * lectura sin re-correr la cadena; si el fichero se
 * movió, corre la cadena sobre el objeto fresco y
 * solo escribe si toca, componiendo lo servido desde
 * el fresco: la mutación concurrente viaja dentro
 * del objeto fresco y sobrevive. Si el fichero
 * desapareció, dejó de ser un objeto o su versión
 * falla cerrado, no escribe nada. La tarea nunca
 * lanza hacia la lectura: la lectura sirve su objeto
 * migrado en memoria en todos los casos.
 */
async function revalidateMigrationWriteBack(
  served: Settings,
  preMigrationJson: string,
): Promise<void> {
  await enqueueSettingsTask(async () => {
    let freshRaw: unknown;
    try {
      const info = await FileSystem.getInfoAsync(SETTINGS_PATH);
      if (!info.exists) return;
      freshRaw = JSON.parse(await FileSystem.readAsStringAsync(SETTINGS_PATH));
    } catch {
      noteMigrationDiagnostic(
        "settings-migration: la re-validación de la escritura de vuelta no pudo re-leer el fichero; no se escribió nada",
      );
      return;
    }
    if (typeof freshRaw !== "object" || freshRaw === null || Array.isArray(freshRaw)) return;
    const fresh = freshRaw as Settings;
    if (fresh.format_version !== undefined) {
      try {
        checkFormatVersion({
          formatId: "settings.json",
          found: fresh.format_version,
          supportedMajor: SETTINGS_FORMAT_VERSION,
          ErrorClass: SettingsVersionError,
        });
      } catch {
        // La versión manda también aquí: sobre una
        // forma que falla cerrado no se escribe nada.
        return;
      }
    }
    if (JSON.stringify(fresh) === preMigrationJson) {
      await writeBackSettings(served);
      return;
    }
    const freshMigration = runSettingsMigrations(
      fresh as unknown as Record<string, unknown>,
      { fileExisted: true },
    );
    if (!freshMigration.touched) return;
    const composed: Settings = {
      ...DEFAULT_SETTINGS,
      ...fresh,
      activeModelId: { ...(fresh.activeModelId ?? {}) },
    };
    await writeBackSettings(composed);
  }).catch(() => {
    // La re-validación nunca rompe la lectura que la
    // encargó: lo servido ya va migrado en memoria.
  });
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
  try {
    await move({ from: tmp, to: SETTINGS_PATH });
  } catch (err) {
    // G-2 (herencia de la auditoría profunda de #117):
    // un movimiento que muere a mitad no deja el
    // temporal huérfano junto al fichero. El barrido
    // nunca tapa el error original, que sigue
    // propagándose como siempre para quien escribe.
    try {
      await FileSystem.deleteAsync(tmp, { idempotent: true });
    } catch {
      // Ni el barrido puede romper la escritura.
    }
    throw err;
  }
}

/**
 * Offensive audit (0.1.18): every change is read → modify → write, one at a
 * time. Before, two changes close together (typing the custom prompt, which
 * saves on every keystroke, while a tool is switched off, or the guide marks a
 * lesson) each read the old file and the last write erased the other change —
 * e.g. a tool the user had just disabled came back enabled.
 */
let settingsQueue: Promise<unknown> = Promise.resolve();
/**
 * G-3: cuántas tareas de la cola están corriendo.
 * readSettings lo consulta para saber si su lectura
 * nació dentro de una mutación (la cola ya serializa
 * y su escritura de vuelta puede ser directa) o fuera
 * (la escritura de vuelta se re-valida encolándose).
 */
let settingsQueueDepth = 0;
function enqueueSettingsTask<T>(task: () => Promise<T>): Promise<T> {
  const run = settingsQueue.then(async () => {
    settingsQueueDepth++;
    try {
      return await task();
    } finally {
      settingsQueueDepth--;
    }
  });
  settingsQueue = run.catch(() => {});
  return run;
}
function mutateSettings(change: (s: Settings) => void): Promise<void> {
  return enqueueSettingsTask(async () => {
    const { settings: s, health } = await readSettingsDetailed();
    if (health === "io" || health === "version") {
      // H-1: el fichero no se pudo leer por un fallo pasajero y su
      // contenido no se juzgó: lo leído son los defaults degradados,
      // y escribirlos encima destruiría un fichero que puede estar
      // sano (modelos, idioma, tema y la lista de herramientas se
      // perderían por un tropiezo de lectura). El cambio se aborta
      // con error y el fichero queda intacto. Con «corrupt» se
      // escribe como siempre: el daño es real y el comportamiento
      // sellado (degradados, marca y aviso) se conserva entero.
      // S16: con «version» manda la misma razón, más fuerte: el
      // fichero es de una versión más nueva y escribir los
      // degradados encima lo destruiría para su lector legítimo.
      throw new SettingsIoError();
    }
    change(s);
    await writeSettings(s);
  });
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
    // S16: también el marcador de versión, por la misma razón.
    await FileSystem.deleteAsync(VERSION_MARKER_PATH, { idempotent: true });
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
  // L-27: el id se sirve solo si es una cadena no vacía;
  // un valor guardado de otro tipo no casa con ningún
  // modelo del catálogo y el tipo servido no miente.
  const id = s.activeModelId[kind];
  return typeof id === "string" && id.length > 0 ? id : null;
}

export async function setActiveModelId(kind: AssetKind, id: string): Promise<void> {
  return mutateSettings((s) => {
    s.activeModelId[kind] = id;
  });
}

/** "Don't show again" preference for the prompt-ideas onboarding carousel. */
export async function getHidePromptIdeas(): Promise<boolean> {
  const s = await readSettings();
  return boolOr(s.hidePromptIdeas, false);
}

export async function setHidePromptIdeas(hide: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.hidePromptIdeas = hide;
  });
}

export async function getExactAlarmsOffered(): Promise<boolean> {
  return boolOr((await readSettings()).exactAlarmsOffered, false);
}

export async function setExactAlarmsOffered(offered: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.exactAlarmsOffered = offered;
  });
}

export async function getPersonalityId(): Promise<PersonalityId> {
  const s = await readSettings();
  // El dominio es la unión PersonalityId de
  // constants/personalities.ts, repetida junto al accesor.
  return enumOr<PersonalityId>(s.personalityId, ["succinct", "detailed", "summary", "custom"], DEFAULT_PERSONALITY_ID);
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
  // L-27: la vía legada mira el tipo, como la cifrada ya
  // hace sobre su valor; un no-texto sirve cadena vacía.
  const legacy = typeof s.customSystemPrompt === "string" ? s.customSystemPrompt : "";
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
  // escrituras seguidas no deben poder llegar al revés. Corre sobre el
  // ayudante de la cola (G-3, L-11) porque su cuerpo LEE los ajustes: esa
  // lectura debe saber que corre dentro de la cola, para que una migración
  // que tocara ahí escriba de vuelta directo y no encargue una
  // re-validación encolada tras esta misma tarea (la forma de PC).
  return enqueueSettingsTask(async () => {
    const km = await privateStore();
    const secured = await km.writePrivateSetting(CUSTOM_PROMPT_KEY, value);
    // m-63: cifrado o memoria, nunca el fichero en claro. El campo
    // legado sale del fichero en ambos caminos: si se cifró, porque
    // ya vive en SecureStore; si no, porque el valor vigente es el
    // volátil y el viejo no debe quedar escrito en claro.
    volatileCustomPrompt = secured ? null : value;
    const { settings: s, health } = await readSettingsDetailed();
    if (health === "io" || health === "version") {
      // H-1: la misma regla que en mutateSettings (esta función
      // escribe el fichero por su cuenta dentro de la cola): con la
      // lectura muerta por E/S no se toca el fichero. El valor
      // vigente ya vive cifrado o en el slot volátil, y el campo
      // legado, si lo había, se queda como está hasta que una
      // lectura buena lo retire. S16: con «version», lo mismo.
      throw new SettingsIoError();
    }
    delete s.customSystemPrompt;
    await writeSettings(s);
  });
}

export async function getMaxTokens(): Promise<number> {
  const s = await readSettings();
  // El dominio es el rango que el propio setter impone
  // desde m-32 (256 a 2048); un valor en rango fuera de
  // las píldoras pasa intacto, como el setter tampoco
  // ajusta a la píldora.
  return cappedOr(s.maxTokens, (n) => n >= 256 && n <= 2048, DEFAULT_MAX_TOKENS);
}

/** Los hilos que ganaron la medida para esa clave (tuningKey), o null si no se ha medido. */
export async function getTunedThreads(key: string): Promise<number | null> {
  const n = (await readSettings()).tunedThreads?.[key];
  return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 8 ? n : null;
}

export async function setTunedThreads(key: string, threads: number): Promise<void> {
  return mutateSettings((s) => {
    s.tunedThreads = { ...(s.tunedThreads && typeof s.tunedThreads === "object" ? s.tunedThreads : {}), [key]: threads };
  });
}

/** La creatividad de la charla; un valor raro en el fichero vale la de fábrica. */
export async function getChatCreativity(): Promise<Creativity> {
  const s = await readSettings();
  return isCreativity(s.chatCreativity) ? s.chatCreativity : DEFAULT_CREATIVITY;
}

export async function setChatCreativity(c: Creativity): Promise<void> {
  return mutateSettings((s) => {
    s.chatCreativity = isCreativity(c) ? c : DEFAULT_CREATIVITY;
  });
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
  return boolOr(s.hapticsEnabled, true);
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
  return boolOr(s.voiceInputEnabled, true);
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
  return boolOr(s.voiceOnDeviceOnly, true);
}

export async function setVoiceOnDeviceOnly(onDeviceOnly: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.voiceOnDeviceOnly = onDeviceOnly;
  });
}

/**
 * 0.1.157: en un teléfono sin PIN ni huella la puerta no protege nada, y NIDO
 * volvía a enseñarla cada vez que se regresaba a él. La decisión de seguir sin
 * ella se guarda; App la olvida en cuanto el teléfono sí tiene con qué cerrar.
 */
export async function getNoGateAccepted(): Promise<boolean> {
  const s = await readSettings();
  return boolOr(s.noGateAccepted, false);
}

export async function setNoGateAccepted(accepted: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.noGateAccepted = accepted;
  });
}

/** 0.1.127: decodificación especulativa (por defecto apagada). */
export async function getSpeculativeEnabled(): Promise<boolean> {
  const s = await readSettings();
  return boolOr(s.speculativeEnabled, false);
}

export async function setSpeculativeEnabled(enabled: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.speculativeEnabled = enabled;
  });
}

/** 0.1.125: fallos seguidos de Whisper (ver whisperFailures). */
export async function getWhisperFailures(): Promise<{ count: number; appVersion: string } | null> {
  const s = await readSettings();
  // L-27 (registro solo del móvil): se sirve solo con la
  // forma que su escritor escribe; su consumidor
  // (VoiceInput) decide la suspensión del dictado sobre
  // el contador, y un contador en texto lo dejaba en NaN.
  const w = s.whisperFailures;
  return w !== null &&
    typeof w === "object" &&
    typeof w.count === "number" &&
    Number.isFinite(w.count) &&
    typeof w.appVersion === "string"
    ? w
    : null;
}

export async function setWhisperFailures(record: { count: number; appVersion: string } | null): Promise<void> {
  return mutateSettings((s) => {
    if (record) s.whisperFailures = record;
    else delete s.whisperFailures;
  });
}

/** VN-13: modelos de dictado lentos en este aparato (ver whisperSlow). */
export async function getWhisperSlow(): Promise<{ ids: string[]; appVersion: string } | null> {
  const s = await readSettings();
  const w = s.whisperSlow;
  return w !== null &&
    typeof w === "object" &&
    Array.isArray(w.ids) &&
    w.ids.every((id) => typeof id === "string") &&
    typeof w.appVersion === "string"
    ? w
    : null;
}

export async function setWhisperSlow(record: { ids: string[]; appVersion: string } | null): Promise<void> {
  return mutateSettings((s) => {
    if (record) s.whisperSlow = record;
    else delete s.whisperSlow;
  });
}

/** Whether NIDO reads its answers aloud (offline system TTS). Default off. */
export async function getReadAloudEnabled(): Promise<boolean> {
  const s = await readSettings();
  return boolOr(s.readAloudEnabled, false);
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
  return boolOr(s.dailySummaryEnabled, false);
}

export async function setDailySummaryEnabled(enabled: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.dailySummaryEnabled = enabled;
  });
}

export async function getMemorySettings(): Promise<MemorySettings> {
  const s = await readSettings();
  // L-27: los conjuntos son los de las píldoras de
  // MemorySettings (TURN_OPTIONS y SESSION_OPTIONS),
  // repetidos junto al accesor; el 0 de sesiones es el
  // «sin tope» legítimo y pasa. Todos los escritores
  // medidos viven dentro de los conjuntos.
  return {
    autoSummarize: boolOr(s.autoSummarize, DEFAULT_MEMORY_SETTINGS.autoSummarize),
    historyTurnThreshold: cappedOr(
      s.historyTurnThreshold,
      (n) => [4, 6, 8, 10].includes(n),
      DEFAULT_MEMORY_SETTINGS.historyTurnThreshold,
    ),
    maxSavedSessions: cappedOr(
      s.maxSavedSessions,
      (n) => [0, 10, 25, 50].includes(n),
      DEFAULT_MEMORY_SETTINGS.maxSavedSessions,
    ),
    autoGenerateTitles: boolOr(s.autoGenerateTitles, DEFAULT_MEMORY_SETTINGS.autoGenerateTitles),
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
  return boolOr(s.deepResearchMode, false);
}

export async function setDeepResearchMode(enabled: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.deepResearchMode = enabled;
  });
}

/**
 * La preferencia de tema guardada: un tema fijo o «system» (seguir al
 * teléfono). UI común (2026-12-12, aprobada por Aldo el 2026-12-11):
 * una instalación nueva, o quien nunca eligió tema, sigue al sistema;
 * quien eligió Daylight o Night Garden lo conserva.
 */
export type ThemePref = ThemeId | "system";

export async function getThemePref(): Promise<ThemePref> {
  const s = await readSettings();
  // Pre-Tier-2 terminal theme ids (midnight/amber/frontier) migrate to
  // Night Garden so dark-mode users keep a dark theme.
  const stored = s.themeId as string | undefined;
  if (stored === "midnight" || stored === "amber" || stored === "frontier") {
    return "nightgarden";
  }
  // L-27: fuera del dominio (y de los legados de arriba), lo guardado
  // cae al defecto, el mismo que el accesor sirve cuando el campo falta.
  return enumOr<ThemePref>(stored, ["daylight", "nightgarden", "system"], "system");
}

export async function setThemePref(theme: ThemePref): Promise<void> {
  return mutateSettings((s) => {
    s.themeId = theme;
  });
}

/** Cómo viste la mascota, o null si nadie la ha tocado; lo que no se reconoce vuelve a lo de fábrica. */
export async function getMascotLook(): Promise<MascotLook | null> {
  const saved = (await readSettings()).mascotLook;
  return saved === undefined ? null : readLook(saved);
}

export async function setMascotLook(look: MascotLook): Promise<void> {
  return mutateSettings((s) => {
    s.mascotLook = look;
  });
}

/** ¿Pidió la persona esconder a NIDO? De fábrica, no: NIDO se ve. */
export async function getMascotHidden(): Promise<boolean> {
  return (await readSettings()).mascotHidden === true;
}

export async function setMascotHidden(hidden: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.mascotHidden = hidden;
  });
}

/** El tema que se pinta: la preferencia, con «system» resuelto por el esquema del teléfono. */
export function resolveThemeId(pref: ThemePref, scheme: string | null | undefined): ThemeId {
  if (pref !== "system") return pref;
  return scheme === "dark" ? "nightgarden" : "daylight";
}

export async function getFontScale(): Promise<FontScale> {
  const s = await readSettings();
  // El dominio es la unión FontScale de este módulo.
  return enumOr<FontScale>(s.fontScale, ["compact", "standard", "large"], "standard");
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

/**
 * 0.1.130 (H-4 de la auditoría sobre la 0.1.129): SOLO la
 * región que la persona eligió, o null. La pestaña de
 * Emergencia solo guarda con setEmergencyRegion ante un
 * cambio explícito, así que «guardada» y «elegida» coinciden.
 * Es el accesor de los caminos del chat (los packs y la caída
 * a la tabla fija): componer un número por la región del
 * locale del teléfono, sin que nadie la haya elegido, sirve
 * el número de otro país sin preguntar (quien viaja, o vive
 * fuera con el teléfono en otro idioma). La validación de
 * forma es la de L-27: la que el propio setter exige.
 */
export async function getChosenEmergencyRegion(): Promise<string | null> {
  const s = await readSettings();
  return typeof s.emergencyRegion === "string" && /^[A-Z]{2}$/.test(s.emergencyRegion)
    ? s.emergencyRegion
    : null;
}

/** 0.1.55: the Emergency tab's country; the device's region until the user picks one. */
export async function getEmergencyRegion(): Promise<string | null> {
  // L-27: se sirve solo un código con la forma que el
  // propio setter exige (/^[A-Z]{2}$/, repetida junto al
  // accesor); si no, la región del dispositivo, que es
  // lo que el accesor ya sirve cuando el campo falta.
  return (await getChosenEmergencyRegion()) ?? deviceRegion();
}

export async function setEmergencyRegion(code: string): Promise<void> {
  if (!/^[A-Z]{2}$/.test(code)) return;
  return mutateSettings((s) => {
    s.emergencyRegion = code;
  });
}

export async function getLanguageId(): Promise<LanguageId> {
  const s = await readSettings();
  // El dominio es la unión LanguageId de este módulo.
  return enumOr<LanguageId>(s.languageId, ["en", "pt", "es"], deviceDefaultLanguage());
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
  return boolOr(s.adaptiveRoutingEnabled, true);
}

export async function setAdaptiveRoutingEnabled(enabled: boolean): Promise<void> {
  return mutateSettings((s) => {
    s.adaptiveRoutingEnabled = enabled;
  });
}

/** Herramientas del agente que el usuario apagó (permisos del agente). */
export async function getDisabledToolNames(): Promise<string[]> {
  const { settings: s, health } = await readSettingsDetailed();
  if (s.disabledToolsUnconfirmed === true) {
    // H-3 (auditoría de Claude sobre la 0.1.141): anota el tipo de
    // bloqueo para que los textos distingan el caso dañado del
    // pasajero. Dañado: el contenido se juzgó y está roto, o la marca
    // quedó escrita en el fichero; reintentar lee lo mismo y no
    // arregla nada. Pasajero: la lectura murió por E/S sin juzgar el
    // fichero («io»); un reintento sí puede salir del bloqueo.
    // toolPermissions lo recoge al marcar la lista como ilegible.
    noteToolPermissionsBlockKind(health === "io" ? "transient" : "damaged");
    throw new DisabledToolsUnconfirmedError();
  }
  return Array.isArray(s.disabledTools)
    ? s.disabledTools.filter((n): n is string => typeof n === "string")
    : [];
}

export async function setDisabledToolNames(names: string[]): Promise<void> {
  return mutateSettings((s) => {
    s.disabledTools = [...new Set(names)].sort();
    // Una lista que el usuario confirma: ya se sabe qué está apagado.
    delete s.disabledToolsUnconfirmed;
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

// ------------------------------------------------- términos del relevo

/** ¿Aceptó ya el usuario las condiciones del relevo entre amigos? */
export async function getP2pTermsAccepted(): Promise<boolean> {
  const s = await readSettings();
  return s.p2pTermsAccepted === true;
}

export async function setP2pTermsAccepted(accepted = true): Promise<void> {
  return mutateSettings((s) => {
    s.p2pTermsAccepted = accepted;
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
  // L-27: la coacción Number() servía el valor inválido
  // convertido (una cadena con una marca enorme aplazaba
  // la oferta para siempre). Se sirve solo una marca
  // epoch finita y positiva, la forma de su escritor; si
  // no, 0: sin aplazamiento, la oferta se enseña.
  const snooze = s.vaultOfferSnoozeUntil;
  return {
    never: s.vaultOfferNever === true,
    snoozeUntil:
      typeof snooze === "number" && Number.isFinite(snooze) && snooze > 0 ? snooze : 0,
  };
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

/** Un valor que no es lo que tiene que ser cuenta como si no estuviera. */
export async function getVersionNotice(): Promise<{ latest: { latestAppVersion: string; tag: string } | null; dismissed: string | null }> {
  const v = (await readSettings()).versionNotice as { latest?: { latestAppVersion?: unknown; tag?: unknown } | null; dismissed?: unknown } | null | undefined;
  const l = v?.latest;
  return {
    latest: typeof l?.latestAppVersion === "string" && typeof l.tag === "string" ? { latestAppVersion: l.latestAppVersion, tag: l.tag } : null,
    dismissed: typeof v?.dismissed === "string" ? v.dismissed : null,
  };
}

export async function setVersionNotice(patch: { latest?: { latestAppVersion: string; tag: string }; dismissed?: string }): Promise<void> {
  return mutateSettings((s) => {
    s.versionNotice = { ...(s.versionNotice && typeof s.versionNotice === "object" ? s.versionNotice : {}), ...patch };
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
