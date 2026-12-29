/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { requireOptionalNativeModule, EventSubscription } from "expo-modules-core";
import { getVoiceOnDeviceOnly } from "../models/settings";
import type { CatalogModel } from "../models/manifest";
import { ensureMicPermission } from "./micPermission";
import { chooseSpeechLanguage, LANGUAGE_NOT_INSTALLED, type SpeechLanguage } from "./speechLanguage";
import { parseEngineState, voiceAvailability, type VoiceAvailability, type VoiceEngineState } from "./voicePolicy";

export type VoiceEvent =
  | { type: "start" }
  | { type: "end" }
  /** 0.1.125: Whisper terminó de grabar y está transcribiendo. */
  | { type: "transcribing" }
  /**
   * 0.1.125 (auditoría de la casa, E-1): Whisper falló en esta sesión y el
   * dictado sigue con el reconocedor de Android (hay que volver a hablar).
   */
  | { type: "fallback"; stage: "record" | "transcribe" | "memory" | "noSpace"; message: string }
  /**
   * Modo conversación: nadie habló (o no se entendió nada) y la escucha
   * terminó sola. No es un error: el modo vuelve a escuchar o se cierra.
   */
  | { type: "noSpeech" }
  | { type: "partial"; text: string }
  | { type: "result"; text: string }
  /** En una charla (`among`): la lengua que oyó el dictado de NIDO, antes del resultado. */
  | { type: "language"; language: string }
  /**
   * VN-16: `whisperHeld` dice por qué no dictó Whisper estando descargado
   * (no cabía en la memoria, apartado por dos fallos, falló en esta
   * sesión), para que el aviso no diga «descarga el dictado de NIDO» a quien
   * ya lo tiene.
   */
  | { type: "error"; code: string; message: string; whisperHeld?: WhisperHeld };

/** VN-16: por qué el dictado de NIDO, descargado, no dictó esta vez. */
export type WhisperHeld = "memory" | "suspended" | "failed";

interface VoiceInputNativeModule {
  isAvailable(): Promise<boolean>;
  engineState(): Promise<string>;
  startListening(onDeviceOnly: boolean, language: string | null, systemService: boolean): Promise<void>;
  /** 0.1.157: idiomas descargados del reconocedor del teléfono; null si Android no lo dice (anterior al 13). */
  installedLanguages?(): Promise<string[] | null>;
  stopListening(): Promise<void>;
  /** 0.1.125: grabación WAV 16 kHz mono para Whisper (solo en el teléfono). */
  startRecording?(path: string, maxMs: number): Promise<void>;
  /**
   * Modo conversación: como startRecording, pero para sola al acabar la
   * frase (onRecordSilence) o si nadie habla (onRecordNoSpeech).
   */
  startRecordingHandsFree?(path: string, maxMs: number, silenceMs: number, noSpeechMs: number): Promise<void>;
  /** `peak`: la muestra más fuerte, de 0 a 32768. */
  stopRecording?(): Promise<{ path: string; durationMs: number; peak?: number } | null>;
  addListener(eventName: string, listener: (event: any) => void): EventSubscription;
}

const VoiceInputNative = requireOptionalNativeModule<VoiceInputNativeModule>("VoiceInput");

/**
 * Whether an on-device speech recognition service is available at all.
 * Android's SpeechRecognizer needs a system-provided recognition service
 * (Google's, or an OEM's) — commonly absent on GrapheneOS / de-Googled
 * builds with no such service installed. Returns false there rather than
 * pretending to work.
 */
export async function voiceEngineState(): Promise<VoiceEngineState> {
  if (!VoiceInputNative) return "none";
  try {
    return parseEngineState(await VoiceInputNative.engineState());
  } catch {
    return "none";
  }
}

/**
 * 0.1.125: ¿está el modelo de Whisper descargado? (La puerta de confianza
 * lo comprueba de verdad antes de abrirlo, en transcribeWithWhisper.)
 */
export async function whisperModelPresent(): Promise<boolean> {
  return (await installedWhisper()).length > 0;
}

/** VN-13: los modelos de dictado que en este teléfono no acabaron a tiempo (en esta versión). */
export async function whisperSlowIds(): Promise<string[]> {
  try {
    const { whisperSlowIn } = await import("./whisperDictation");
    const { getWhisperSlow } = await import("../models/settings");
    const { APP_VERSION } = await import("../security/backup");
    return whisperSlowIn(await getWhisperSlow(), APP_VERSION);
  } catch {
    return [];
  }
}

/** Los modelos de dictado descargados, el más preciso primero. */
export async function installedWhisper(): Promise<CatalogModel[]> {
  if (!VoiceInputNative?.startRecording) return [];
  try {
    const { whisperAssets } = await import("./whisperDictation");
    const FileSystem = await import("expo-file-system/legacy");
    const out: CatalogModel[] = [];
    for (const asset of whisperAssets()) {
      const info = await FileSystem.getInfoAsync(`${FileSystem.documentDirectory}${asset.filename}`);
      if (info.exists && (info as { size?: number }).size === asset.sizeBytes) out.push(asset);
    }
    return out;
  } catch {
    return [];
  }
}

/** Si el dictado puede usarse ahora, con el ajuste «solo en el teléfono». */
export async function voiceInputAvailability(): Promise<VoiceAvailability> {
  const [state, onDeviceOnly, whisper] = await Promise.all([
    voiceEngineState(),
    getVoiceOnDeviceOnly().catch(() => true),
    whisperModelPresent(),
  ]);
  // 0.1.125: Whisper es en el teléfono por construcción.
  if (whisper) return { available: true, onDevice: true };
  return voiceAvailability(state, onDeviceOnly);
}

export async function isVoiceInputAvailable(): Promise<boolean> {
  return (await voiceInputAvailability()).available;
}

/**
 * Starts one listening session. With «solo en el teléfono» (the default) the
 * native side uses the on-device recognizer or refuses; otherwise it prefers
 * the on-device one and falls back to the system service with
 * EXTRA_PREFER_OFFLINE (see modules/voice-input). Resolves with the
 * final transcript once the recognizer reports a result, or null on
 * error/cancel. `onEvent` is optional, for UI feedback (e.g. partial
 * results, listening state) beyond the final resolved text.
 */
/**
 * Auditoría completa 2026-10-31 (F1 M-4): margen tras el fin de la
 * voz. El reconocedor emite primero el fin (onEndOfSpeech) y después
 * el resultado o el error, así que no se puede resolver en el fin
 * sin romper el dictado normal; pero si tras el fin no llega ni
 * resultado ni error (el usuario paró con otro toque y el nativo
 * solo emitió el fin), la promesa quedaba colgada para siempre y
 * los oyentes vivos. Pasado este margen sin desenlace, la sesión
 * se cierra con null y los oyentes se quitan: un resultado tardío
 * ya no puede llamar a onEvent con la sesión muerta.
 */
// Auditoría 2026-12-15 (MF6): 1 s era menos de lo que tarda el
// reconocedor en el teléfono en dar el texto final de un dictado largo
// (sobre todo sin red), y se perdía lo dictado. El margen es ahora de
// 8 s y cada resultado parcial que llega tras el fin lo vuelve a abrir,
// porque es señal de que el reconocedor sigue trabajando.
export const END_GRACE_MS = 8000;

/** Opciones de una escucha. */
export interface ListenOptions {
  /**
   * Modo conversación (manos libres): la escucha termina sola cuando
   * acabas la frase o cuando nadie habla, sin ningún toque.
   */
  handsFree?: boolean;
  /**
   * El idioma de quien va a hablar (es, en o pt). Sin él, el de NIDO: en el
   * traductor cara a cara cada persona habla el suyo.
   */
  language?: string;
  /**
   * Una charla: el modelo de oír se abre mientras alguien habla y queda abierto
   * para la frase siguiente. Quien lo pide llama después a coolWhisper().
   */
  keepOpen?: boolean;
  /** Las lenguas de la charla, para que el dictado de NIDO diga cuál oyó (evento «language»). */
  among?: readonly string[];
  /** Silencio que da la frase por terminada, en manos libres. */
  silenceMs?: number;
}

/** Modo conversación: silencio tras la frase que da la frase por terminada. */
export const HANDS_FREE_SILENCE_MS = 1200;
/** Modo conversación: espera máxima a que empieces a hablar. */
export const HANDS_FREE_NO_SPEECH_MS = 8000;

/**
 * Errores del reconocedor de Android que significan «nadie habló» o «no se
 * entendió nada» (ERROR_SPEECH_TIMEOUT y ERROR_NO_MATCH).
 */
const ANDROID_NO_SPEECH_CODES = new Set(["6", "7"]);

/**
 * 0.1.125: la sesión de Whisper en curso (para que stopListening la pare).
 * Modo conversación: `cancel` la para sin transcribir y borra el audio.
 */
let whisperSession: { stop: () => void; cancel: () => void } | null = null;
/** Por debajo de −60 dBFS no hay ni ruido de cuarto: el micrófono está mudo. */
const SILENT_PEAK = 33;
/** La transcripción en curso, para poder cortarla (cancelListening). */
let transcription: AbortController | null = null;

/**
 * 0.1.128 (auditoría profunda H-7): hay como mucho UNA sesión de dictado a
 * la vez. Una segunda llamada mientras la primera graba, escucha o
 * transcribe resuelve null sin tocar la primera (antes pisaba la sesión de
 * módulo y el cierre de la primera dejaba la segunda sin parada).
 */
let dictationActive = false;

/**
 * Se pidió cortar la escucha mientras aún arrancaba (auditoría en solo
 * lectura de otra sesión, 2026-12-16): antes de que exista la sesión de
 * Whisper, cancelListening solo podía parar el reconocedor de Android, y
 * la grabación de Whisper arrancaba después y seguía hasta 8 o 30 s con
 * el modo ya cerrado, dejando su WAV en la caché. Cada paso del arranque
 * mira esta marca y, si está, no graba o para y borra lo grabado.
 */
let cancelPending = false;

/**
 * V-4: la sesión de Whisper ya existe (aunque la grabación siga
 * arrancando). Distingue «parar antes de que exista la sesión»
 * (marca de cancelación) de «parar otra vez mientras se
 * transcribe» (una segunda parada no cancela nada: H-7).
 */
let whisperSessionBegun = false;

/** Para las pruebas: ¿hay una sesión de dictado en curso? */
export function isDictationActive(): boolean {
  return dictationActive;
}

/**
 * 0.1.125 (decisión del dueño: «Whisper primero, Android de respaldo»):
 * Whisper si su modelo está descargado, cabe en la memoria de ahora y no
 * está apartado por fallos seguidos; si no, el reconocedor de Android como
 * hasta ahora. Auditoría de la casa (E-1): el respaldo cubre también el
 * FALLO de Whisper en la sesión (grabar o transcribir), no solo el modelo
 * ausente o la falta de memoria.
 */
export async function startListening(onEvent?: (event: VoiceEvent) => void, opts: ListenOptions = {}): Promise<string | null> {
  if (!VoiceInputNative) return null;
  if (dictationActive) return null;
  dictationActive = true;
  cancelPending = false;
  whisperSessionBegun = false;
  try {
    // El permiso se pide aquí, y no desde la parte nativa, para que el diálogo
    // de Android no cierre NIDO con llave (micPermission.ts).
    if ((await ensureMicPermission()) !== "granted") {
      onEvent?.({ type: "error", code: "E_PERMISSION_DENIED", message: "Microphone permission denied" });
      return null;
    }
    if (cancelPending) return null;
    return await startListeningSession(onEvent, opts);
  } finally {
    dictationActive = false;
    cancelPending = false;
    whisperSessionBegun = false;
  }
}

async function startListeningSession(onEvent: ((event: VoiceEvent) => void) | undefined, opts: ListenOptions): Promise<string | null> {
  // E-2: barre los WAV que quedaron de una sesión cortada (proceso muerto
  // grabando): el audio no sobrevive a la sesión que lo grabó.
  await sweepDictationWavs();
  const installed = await installedWhisper();
  let held: WhisperHeld | undefined;
  if (installed.length > 0) {
    const { warmWhisperId, whisperToUse, whisperSuspended } = await import("./whisperDictation");
    const { readRamSnapshot } = await import("../inference/ramBudget");
    const { getWhisperFailures } = await import("../models/settings");
    const { APP_VERSION } = await import("../security/backup");
    const suspended = whisperSuspended(await getWhisperFailures().catch(() => null), APP_VERSION);
    const slow = await whisperSlowIds();
    if (cancelPending) return null;
    // El que quedó abierto ya tiene su memoria: no hay que volver a buscarle sitio.
    const use = installed.find((m) => m.id === warmWhisperId()) ?? whisperToUse(installed, readRamSnapshot(), slow);
    if (!suspended && use) {
      return listenWithWhisper(onEvent, opts, use);
    }
    held = suspended ? "suspended" : "memory";
  }
  if (cancelPending) return null;
  return listenWithAndroid(onEvent, opts, held);
}

/**
 * E-2: borra los WAV de dictado que haya en la caché. Nunca lanza.
 * S15 (V-13): también lo llama el arranque, no solo el próximo
 * dictado: si el proceso murió grabando o transcribiendo, el WAV
 * en claro no espera en la caché a que el usuario vuelva a dictar.
 */
export async function sweepDictationWavs(opts: { skipWhileDictating?: boolean } = {}): Promise<void> {
  // S15 × V-4 (choque de la cadena): el arranque lanza sus rutinas sin
  // esperarlas, y el barrido va detrás del de la restauración
  // interrumpida. Si en ese rato la persona ya empezó a dictar, el
  // barrido del arranque borraba el WAV que se estaba grabando. Desde
  // el arranque se barre solo sin dictado en curso, y se vuelve a
  // mirar antes de cada borrado. El barrido del propio dictado (al
  // empezar la sesión, antes de grabar) sigue igual.
  const busy = () => opts.skipWhileDictating === true && dictationActive;
  try {
    if (busy()) return;
    const FileSystem = await import("expo-file-system/legacy");
    const dir = FileSystem.cacheDirectory;
    if (!dir || typeof FileSystem.readDirectoryAsync !== "function") return;
    const { isDictationWav } = await import("./whisperDictation");
    for (const name of await FileSystem.readDirectoryAsync(dir)) {
      if (busy()) return;
      if (isDictationWav(name)) await FileSystem.deleteAsync(`${dir}${name}`, { idempotent: true }).catch(() => {});
    }
  } catch {
    // Higiene: si falla, el próximo dictado lo reintenta.
  }
}

/** E-1: anota un fallo de Whisper (con 2 seguidos en esta versión se aparta). */
async function noteWhisperFailure(): Promise<void> {
  try {
    const { afterWhisperFailure } = await import("./whisperDictation");
    const { getWhisperFailures, setWhisperFailures } = await import("../models/settings");
    const { APP_VERSION } = await import("../security/backup");
    await setWhisperFailures(afterWhisperFailure(await getWhisperFailures(), APP_VERSION));
  } catch {
    // Sin registro, el siguiente dictado vuelve a intentar Whisper.
  }
}

/** VN-13: anota que este modelo no acabó a tiempo en este teléfono (no es un fallo). */
async function noteWhisperSlow(id: string): Promise<void> {
  try {
    const { afterWhisperSlow } = await import("./whisperDictation");
    const { getWhisperSlow, setWhisperSlow } = await import("../models/settings");
    const { APP_VERSION } = await import("../security/backup");
    await setWhisperSlow(afterWhisperSlow(await getWhisperSlow(), id, APP_VERSION));
  } catch {
    // Sin registro, la próxima vez vuelve a probar el modelo preciso.
  }
}

/** VN-17: ¿falló la grabación por falta de espacio? (el nativo lo dice con su código). */
const isNoSpace = (e: unknown): boolean => (e as { code?: unknown })?.code === "E_NO_SPACE";

async function noteWhisperSuccess(): Promise<void> {
  try {
    const { getWhisperFailures, setWhisperFailures } = await import("../models/settings");
    if (await getWhisperFailures()) await setWhisperFailures(null);
  } catch {
    // Nada que limpiar.
  }
}

function listenWithWhisper(onEvent: ((event: VoiceEvent) => void) | undefined, opts: ListenOptions = {}, model?: CatalogModel): Promise<string | null> {
  const native = VoiceInputNative!;
  // Modo conversación: sin la grabación que para sola (módulo viejo), el
  // reconocedor de Android, que también termina solo.
  if (opts.handsFree && !native.startRecordingHandsFree) return listenWithAndroid(onEvent, opts);
  return new Promise((resolve) => {
    let finished = false;
    const subs: EventSubscription[] = [];
    let wavPath: string | null = null;
    let recordWatchdog: ReturnType<typeof setTimeout> | null = null;
    // H-7: el cierre de esta sesión solo suelta SU referencia.
    let cancelledByUser = false;
    const mine = {
      stop: () => void stopAndTranscribe(),
      cancel: () => {
        cancelledByUser = true;
        void stopAndDiscard(null);
      },
    };
    let stopping = false;
    const done = (text: string | null) => {
      if (finished) return;
      finished = true;
      if (recordWatchdog) clearTimeout(recordWatchdog);
      subs.forEach((s) => s.remove());
      if (whisperSession === mine) whisperSession = null;
      resolve(text);
    };
    // E-2: el audio se borra al acabar, salga bien o mal (transcribeWithWhisper
    // ya lo borra; esto cubre stopRecording fallido o sin transcripción).
    const deleteWav = async () => {
      if (!wavPath) return;
      const FileSystem = await import("expo-file-system/legacy");
      await FileSystem.deleteAsync(wavPath, { idempotent: true }).catch(() => {});
    };
    // E-1: si Whisper falla, la sesión cae al reconocedor de Android.
    // VN-17: una grabación que muere a medias (sin espacio en el disco, una
    // llamada que toma el micrófono) no es culpa de Whisper y no cuenta para
    // apartarlo; sin espacio, el aviso lo dice.
    const fallBackToAndroid = async (stage: "record" | "transcribe" | "noSpace", e: unknown, count = true) => {
      if (count && stage !== "noSpace") await noteWhisperFailure();
      onEvent?.({ type: "fallback", stage, message: e instanceof Error ? e.message : String(e) });
      done(await listenWithAndroid(onEvent, opts, "failed"));
    };
    // E-1/H-1: Whisper ya no cabe en la memoria al transcribir. No es un
    // fallo de Whisper (no cuenta para apartarlo): la sesión cae al
    // reconocedor de Android, y hay que volver a hablar.
    const fallBackForMemory = async () => {
      onEvent?.({ type: "fallback", stage: "memory", message: "not enough free memory to transcribe" });
      done(await listenWithAndroid(onEvent, opts, "memory"));
    };
    // Modo conversación: para la grabación SIN transcribir y borra el audio,
    // porque nadie habló (noSpeech) o porque el modo se cerró (cancel).
    const stopAndDiscard = async (event: VoiceEvent | null) => {
      if (stopping || finished) return;
      stopping = true;
      if (whisperSession === mine) whisperSession = null;
      await Promise.resolve(native.stopRecording!()).catch(() => null); // silencio-justificado: el audio se borra igual y no hay nada que transcribir
      await deleteWav();
      if (event) onEvent?.(event);
      done(null);
    };
    // V-1 (caza de errores de la casa, 2026-12-16): la grabación murió
    // en el nativo (onRecordError) o no llegó ningún evento de cierre en
    // el plazo del vigilante. Se trata como un fallo de grabación más:
    // el audio se borra y la sesión cae al reconocedor de Android, en
    // vez de quedarse «escuchando» con la pantalla encendida hasta que
    // el usuario pulse Terminar.
    const stopAndFail = async (message: string, from: "native" | "watchdog", code?: string) => {
      if (stopping || finished) return;
      stopping = true;
      if (whisperSession === mine) whisperSession = null;
      await Promise.resolve(native.stopRecording!()).catch(() => null); // silencio-justificado: el hilo ya cerró el WAV o no hay nada que cerrar
      await deleteWav();
      // VN-17: el nativo avisa de que la grabación murió (disco lleno, el
      // micrófono tomado): no cuenta como fallo de Whisper. El vigilante
      // sí (el hilo nativo no dio señales).
      const stage = code === "E_NO_SPACE" ? "noSpace" : "record";
      await fallBackToAndroid(stage, new Error(message), from === "watchdog");
    };
    const stopAndTranscribe = async () => {
      if (stopping || finished) return;
      stopping = true;
      if (whisperSession === mine) whisperSession = null;
      let rec: { path: string; durationMs: number; peak?: number } | null;
      try {
        rec = await native.stopRecording!();
      } catch (e) {
        await deleteWav();
        return fallBackToAndroid("record", e);
      }
      onEvent?.({ type: "end" });
      if (!rec) {
        await deleteWav();
        return done(null);
      }
      // V-14: «Terminar» durante la transcripción la para de
      // verdad: la marca se comprueba antes de transcribir (y
      // otra vez tras la puerta de memoria), y el audio se borra
      // sin transcribir. Sin la comprobación, Whisper trabajaba
      // entera para tirar el texto.
      if (cancelPending) {
        await deleteWav();
        return done(null);
      }
      // Micrófono mudo (apagado en Android, o en una llamada): no hay nada que
      // transcribir, y con silencio Whisper tarda más que con una frase.
      if (rec.peak !== undefined && rec.peak < SILENT_PEAK) {
        await deleteWav();
        onEvent?.({ type: "result", text: "" });
        return done(null);
      }
      // H-1 (auditoría profunda): la puerta de memoria se cobró al empezar
      // a grabar, pero los ~388 MB se gastan AHORA, hasta 30 s después
      // (puede haber un turno generando o un modelo de fotos cargado): se
      // vuelve a cobrar con la memoria de este momento.
      let asset: CatalogModel | null = null;
      let lighter: CatalogModel | null = null;
      try {
        const { warmWhisperId, whisperToUse, whisperFitsNow } = await import("./whisperDictation");
        const { readRamSnapshot } = await import("../inference/ramBudget");
        const installedNow = await installedWhisper();
        const snapshot = readRamSnapshot();
        asset = installedNow.find((m) => m.id === warmWhisperId()) ?? whisperToUse(installedNow, snapshot, await whisperSlowIds());
        // VN-13: el modelo ligero, si está, por si el preciso no acaba a tiempo.
        lighter =
          installedNow
            .filter((m) => asset !== null && m.id !== asset.id && m.sizeBytes < asset.sizeBytes && whisperFitsNow(snapshot, m))
            .sort((a, b) => a.sizeBytes - b.sizeBytes)[0] ?? null;
        if (!asset) {
          await deleteWav();
          return fallBackForMemory();
        }
      } catch {
        await deleteWav();
        return fallBackForMemory();
      }
      if (cancelPending) {
        await deleteWav();
        return done(null);
      }
      onEvent?.({ type: "transcribing" });
      const abort = new AbortController();
      transcription = abort;
      try {
        const { transcribeWithWhisper, WhisperTimeoutError } = await import("./whisperDictation");
        const i18n = (await import("../i18n")).default as { language?: string };
        // La URI que creó esta sesión (file://…), no la ruta que devuelve el
        // nativo: con ella se transcribe y, sobre todo, se BORRA (deleteAsync
        // de expo solo acepta URIs file://).
        // VN-11: el pico de la grabación dice si hubo voz (eco de la guía o no).
        const path = wavPath ?? rec.path;
        const options = { uiLanguage: opts.language ?? i18n.language, signal: abort.signal, peak: rec.peak, among: opts.among, onLanguage: (language: string) => onEvent?.({ type: "language", language }) };
        let text: string;
        try {
          text = await transcribeWithWhisper(path, asset, { ...options, keepWav: lighter !== null });
          if (lighter) await deleteWav();
        } catch (e) {
          // VN-13: el modelo preciso no acabó a tiempo (un teléfono lento).
          // No es un fallo de Whisper: se aparta ESE modelo en este teléfono
          // y la misma grabación se transcribe con el ligero, sin volver a
          // hablar. Otro error sigue como siempre.
          if (!lighter || !(e instanceof WhisperTimeoutError) || abort.signal.aborted) throw e;
          await noteWhisperSlow(asset.id);
          text = await transcribeWithWhisper(path, lighter, options);
        }
        // Cortada por la persona: ni acierto ni fallo.
        if (abort.signal.aborted) return done(null);
        await noteWhisperSuccess();
        onEvent?.({ type: "result", text });
        done(text.length > 0 ? text : null);
      } catch (e) {
        await deleteWav();
        if (abort.signal.aborted) return done(null);
        return fallBackToAndroid("transcribe", e);
      } finally {
        if (transcription === abort) transcription = null;
      }
    };
    void (async () => {
      try {
        const FileSystem = await import("expo-file-system/legacy");
        const { dictationWavPath, WHISPER_MAX_RECORD_MS } = await import("./whisperDictation");
        wavPath = dictationWavPath(FileSystem.cacheDirectory ?? "");
        subs.push(native.addListener("onRecordLimit", () => void stopAndTranscribe()));
        subs.push(
          native.addListener("onRecordError", (e: { message?: string; code?: string }) =>
            void stopAndFail(e?.message ?? "recording failed", "native", e?.code),
          ),
        );
        if (cancelPending) return done(null);
        whisperSession = mine;
        whisperSessionBegun = true;
        if (opts.handsFree) {
          subs.push(
            native.addListener("onRecordSilence", () => void stopAndTranscribe()),
            native.addListener("onRecordNoSpeech", () => void stopAndDiscard({ type: "noSpeech" })),
          );
          await native.startRecordingHandsFree!(wavPath, WHISPER_MAX_RECORD_MS, opts.silenceMs ?? HANDS_FREE_SILENCE_MS, HANDS_FREE_NO_SPEECH_MS);
        } else {
          await native.startRecording!(wavPath, WHISPER_MAX_RECORD_MS);
        }
        // Cortada mientras arrancaba (por cancel o por la marca): la
        // grabación que acaba de empezar se para y su audio se borra.
        if (cancelledByUser || cancelPending) {
          await Promise.resolve(native.stopRecording!()).catch(() => null); // silencio-justificado: se para una grabación que nadie va a usar; el audio se borra igual
          await deleteWav();
          if (whisperSession === mine) whisperSession = null;
          return done(null);
        }
        // V-1: vigilante. El nativo promete un evento de cierre por
        // grabación; si su hilo muere sin emitirlo, sin este plazo la
        // sesión se quedaba abierta para siempre.
        recordWatchdog = setTimeout(
          () => void stopAndFail("recording watchdog: no terminal event from the native recorder", "watchdog"),
          WHISPER_MAX_RECORD_MS + 10_000,
        );
        onEvent?.({ type: "start" });
        if (opts.keepOpen && model) (await import("./whisperDictation")).warmWhisper(model);
      } catch (e) {
        if (whisperSession === mine) whisperSession = null;
        subs.forEach((s) => s.remove());
        await deleteWav();
        // El permiso de micrófono denegado no es un fallo de Whisper: Android
        // también lo necesita, así que ahí no hay respaldo posible.
        if ((e as { code?: string })?.code === "E_PERMISSION_DENIED") {
          onEvent?.({ type: "error", code: "E_PERMISSION_DENIED", message: e instanceof Error ? e.message : String(e) });
          return done(null);
        }
        // VN-17: sin espacio para el WAV no hay fallo de Whisper que contar.
        if (isNoSpace(e)) return fallBackToAndroid("noSpace", e, false);
        await fallBackToAndroid("record", e);
      }
    })();
  });
}

/** La variante del idioma de NIDO que el reconocedor de este teléfono puede escuchar. */
async function listeningLanguage(asked?: string): Promise<SpeechLanguage> {
  const [installed, { default: i18n }] = await Promise.all([
    Promise.resolve(VoiceInputNative?.installedLanguages?.() ?? null).catch(() => null), // silencio-justificado: sin saber qué hay descargado se pide la variante preferida y, si falta, Android lo dice con su error
    import("../i18n"),
  ]);
  return chooseSpeechLanguage(asked ?? i18n.language, Intl.DateTimeFormat().resolvedOptions().locale, installed);
}

function listenWithAndroid(
  onEvent: ((event: VoiceEvent) => void) | undefined,
  opts: ListenOptions = {},
  held?: WhisperHeld,
): Promise<string | null> {
  if (!VoiceInputNative) return Promise.resolve(null);
  const heldInfo = held ? { whisperHeld: held } : {};

  return new Promise((resolve) => {
    const subscriptions: EventSubscription[] = [];
    let resolved = false;
    let endTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = (text: string | null) => {
      if (resolved) return;
      resolved = true;
      if (endTimer) clearTimeout(endTimer);
      subscriptions.forEach((s) => s.remove());
      resolve(text);
    };

    subscriptions.push(
      VoiceInputNative.addListener("onSpeechStart", () => onEvent?.({ type: "start" })),
      VoiceInputNative.addListener("onSpeechEnd", () => {
        onEvent?.({ type: "end" });
        if (!endTimer) endTimer = setTimeout(() => finish(null), END_GRACE_MS);
      }),
      VoiceInputNative.addListener("onPartialResults", (e: { text: string }) => {
        onEvent?.({ type: "partial", text: e.text });
        if (endTimer) {
          clearTimeout(endTimer);
          endTimer = setTimeout(() => finish(null), END_GRACE_MS);
        }
      }),
      VoiceInputNative.addListener("onResults", (e: { text: string }) => {
        onEvent?.({ type: "result", text: e.text });
        finish(e.text);
      }),
      VoiceInputNative.addListener("onError", (e: { code: string; message: string }) => {
        // Modo conversación: «nadie habló» no es un error.
        if (opts.handsFree && ANDROID_NO_SPEECH_CODES.has(e.code)) onEvent?.({ type: "noSpeech" });
        else onEvent?.({ type: "error", code: e.code, message: e.message, ...heldInfo });
        finish(null);
      })
    );

    getVoiceOnDeviceOnly()
      .catch(() => true)
      .then(async (onDeviceOnly) => {
        if (cancelPending) return finish(null);
        const language = await listeningLanguage(opts.language);
        if (cancelPending) return finish(null);
        if (language.missing && onDeviceOnly) {
          throw Object.assign(new Error(`On-device recognizer has no ${language.tag}`), { code: LANGUAGE_NOT_INSTALLED });
        }
        await VoiceInputNative.startListening(onDeviceOnly, language.tag, language.missing);
        // Cortada mientras el reconocedor arrancaba: el «parar» de
        // cancelListening llegó antes de que hubiera nada que parar.
        if (cancelPending) {
          await VoiceInputNative.stopListening().catch(() => {}); // silencio-justificado: se para un reconocedor que nadie va a usar
          finish(null);
        }
      })
      .catch((e: unknown) => {
        // Pasada como usuario (2026-12-16): el arranque rechazado (sobre
        // todo el permiso de micrófono denegado) resolvía null sin ningún
        // evento. El modo conversación lo contaba como «nadie habló» y se
        // despedía anunciando silencio en vez de decir que falta el
        // permiso; ahora el motivo llega como error, con su código.
        const code = (e as { code?: unknown })?.code;
        onEvent?.({
          type: "error",
          code: typeof code === "string" ? code : "E_START_FAILED",
          message: e instanceof Error ? e.message : String(e),
          ...heldInfo,
        });
        finish(null);
      });
  });
}

export async function stopListening(): Promise<void> {
  if (!VoiceInputNative) return;
  // 0.1.125: con Whisper, parar es «termina de grabar y transcribe».
  if (whisperSession) {
    whisperSession.stop();
    return;
  }
  // V-4: la sesión de Whisper aún no existe y el segundo toque
  // ya llegó: se deja la marca, como hace cancelListening, para
  // que el arranque la vea en sus controles y no empiece a
  // grabar. Sin la marca, la grabación arrancaba después sin que
  // nadie la parara y a los 30 s se transcribía sola. Si la
  // sesión ya existe (aunque la parada esté transcribiendo), una
  // segunda parada no marca nada (H-7).
  if (dictationActive && !whisperSessionBegun) cancelPending = true;
  await VoiceInputNative.stopListening().catch(() => {});
}

/**
 * Corta la escucha en curso sin usar lo grabado. Con Whisper para la
 * grabación, borra el audio y no transcribe, o corta la transcripción si ya
 * había empezado; con el reconocedor de Android lo para (quien escucha
 * descarta lo que llegue).
 */
export async function cancelListening(): Promise<void> {
  if (!VoiceInputNative) return;
  if (whisperSession) {
    whisperSession.cancel();
    return;
  }
  if (transcription) {
    transcription.abort();
    return;
  }
  // Aún arrancando: cada paso del arranque verá la marca.
  if (dictationActive) cancelPending = true;
  await VoiceInputNative.stopListening().catch(() => {}); // silencio-justificado: no había escucha que parar
}
