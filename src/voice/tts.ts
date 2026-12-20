/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * tts.ts — NIDO: lectura en voz alta. Primero la voz Kokoro del teléfono
 * (ver abajo); si no está o no cabe, el motor TTS del sistema.
 *
 * Auditoría de la 0.1.112, bloque 3: la cabecera decía «100% offline,
 * voces preinstaladas, sin red», y no lo es por construcción. Android
 * declara voces que necesitan red (Voice.isNetworkConnectionRequired),
 * y expo-speech no expone ese dato: su getVoices solo devuelve
 * identificador, nombre, calidad e idioma. Lo que NIDO sí hace ahora:
 * descarta las voces cuyo nombre las declara de red y prefiere las que
 * se declaran locales (la convención «…-network» / «…-local» del motor
 * de Google, el de casi todos los Android), ver chooseVoice. Con un
 * motor que no siga esa convención NIDO no puede saberlo, y el texto
 * del ajuste lo dice (voiceSettings.readAloudValue).
 */

import * as Speech from "expo-speech";
import i18n from "../i18n";
import { stripThinking } from "../services/thinking";
import { kokoroEngine, kokoroLangFor, type KokoroEnd, type KokoroEngine, type KokoroSkip } from "./kokoro/engine";
import { detectTextLang } from "../rag/grounding";

/**
 * Voz Kokoro (src/voice/kokoro): si el modelo y la voz del idioma están
 * descargados y caben en la memoria de ese momento, la lectura usa esa
 * voz neuronal, en el teléfono y sin internet. Si no, la del sistema,
 * como siempre. El motor se puede cambiar en los tests.
 */
let kokoro: Pick<KokoroEngine, "speak" | "stop"> = kokoroEngine;

/** Solo para tests. */
export function __setKokoroForTests(engine: Pick<KokoroEngine, "speak" | "stop">): void {
  kokoro = engine;
}

/**
 * Auditoría completa 2026-10-31 (F1 M-3): la lectura forzaba siempre
 * voz y locale es-MX, con la app en inglés o en portugués el texto se
 * leía con voz española y resultaba difícil de entender. El locale de
 * lectura sale ahora del idioma de la app, con la variante regional
 * que la app ya usa como referencia en cada idioma.
 */
const SPEECH_LOCALES: Record<string, string> = {
  es: "es-MX",
  en: "en-US",
  pt: "pt-BR",
};

/**
 * 0.1.151 (pasada del dueño): el idioma en que se LEE un texto. Antes era
 * siempre el de la app, así que con la app en inglés una respuesta en
 * español sonaba con la fonética inglesa (Kokoro y voz del sistema). Ahora
 * manda el idioma del propio texto cuando se distingue con claridad (las
 * mismas pistas que usa el juez de anclaje); si no, el de la app.
 */
export function readingLanguage(text: string, appLanguage: string | null | undefined): string {
  return detectTextLang(text) ?? (appLanguage ?? "");
}

/**
 * Con qué voz sonó una lectura. `reason` dice por qué no fue la voz NIDO
 * (Kokoro) cuando no lo fue; `lang`, el idioma en que se leyó.
 */
export interface VoiceUsed {
  engine: "kokoro" | "system";
  reason?: KokoroSkip | "speak-failed" | "kokoro-error";
  lang: string;
}

export function speechLocaleFor(appLanguage: string | null | undefined): string {
  const base = (appLanguage ?? "").toLowerCase().split("-")[0];
  // Sin idioma conocido manda la lengua de respaldo declarada (en).
  return SPEECH_LOCALES[base] ?? "en-US";
}

// Auditoría 2026-12-15 (MF14): solo se guarda una voz ENCONTRADA. Al
// arrancar, el motor TTS de Android puede devolver la lista vacía o fallar
// mientras se inicia; guardar ese «ninguna» dejaba la app leyendo con la
// voz por defecto (quizá de red) hasta reiniciarla.
const voiceCache = new Map<string, string>();

/** Solo para tests. */
export function __resetVoiceCacheForTests(): void {
  voiceCache.clear();
}

/** Lo que chooseVoice lee de cada voz (el Voice de expo-speech). */
export interface VoiceLike {
  identifier: string;
  name?: string;
  language: string;
}

/** ¿El nombre de la voz la declara de red o local? (convención del motor de Google). */
const NETWORK_VOICE_RE = /(?:^|[-_ ])network(?:$|[-_ ])/i;
const LOCAL_VOICE_RE = /(?:^|[-_ ])local(?:$|[-_ ])/i;
const declares = (v: VoiceLike, re: RegExp) => re.test(v.identifier) || (v.name !== undefined && re.test(v.name));

/**
 * Bloque 3 (auditoría 0.1.112): elige la voz del idioma de lectura
 * sin las que se declaran de red. Orden: local declarada y del locale
 * exacto; local del idioma; sin marca del locale exacto; sin marca del
 * idioma. Si todas las del idioma son de red, null: speakAloud no pasa
 * voz y el motor usa su voz por defecto (NIDO no puede saber si esa es
 * local; el texto del ajuste lo declara).
 */
export function chooseVoice(voices: readonly VoiceLike[], locale: string): string | null {
  const lang = locale.toLowerCase();
  const prefix = lang.split("-")[0];
  const same = voices.filter((v) => v.language?.toLowerCase().startsWith(prefix) && !declares(v, NETWORK_VOICE_RE));
  const exact = (v: VoiceLike) => v.language.toLowerCase().startsWith(lang);
  const local = (v: VoiceLike) => declares(v, LOCAL_VOICE_RE);
  const pick =
    same.find((v) => local(v) && exact(v)) ??
    same.find(local) ??
    same.find(exact) ??
    same[0];
  return pick?.identifier ?? null;
}

/** Elige la mejor voz del idioma de lectura disponible en el dispositivo. */
async function pickVoice(locale: string): Promise<string | undefined> {
  const cached = voiceCache.get(locale);
  if (cached !== undefined) return cached;
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const pick = chooseVoice(voices, locale);
    if (pick) voiceCache.set(locale, pick);
    return pick ?? undefined;
  } catch {
    return undefined;
  }
}

/** Limpia markdown y bloques de código antes de leer. */
export function cleanForSpeech(text: string): string {
  // Auditoría 0.1.93: el razonamiento de un modelo que razona
  // (<think>…</think>) se leía en voz alta entero antes de la respuesta.
  // En pantalla va plegado; en voz no se lee. Un razonamiento sin cerrar
  // (se quedó sin respuesta) no se lee tampoco.
  return stripThinking(text)
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[#*_>~]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\n{2,}/g, ". ")
    .replace(/\s{2,}/g, " ")
    .trim()
    // Tope de seguridad muy por encima de una respuesta normal. Antes era
    // 2000 y la lectura se cortaba a media frase (auditoría 2026-12-15,
    // MF13); ahora el texto se lee entero en trozos (splitForSpeech).
    .slice(0, MAX_SPOKEN_CHARS);
}

/** Lo más largo que se llega a leer de una respuesta. */
export const MAX_SPOKEN_CHARS = 20_000;
/** Android no acepta más de 4000 caracteres por llamada; queda margen. */
const SPEECH_CHUNK_CHARS = 3_500;

/**
 * Auditoría 2026-12-15 (MF13): parte el texto en trozos que el motor
 * acepta, cortando en un final de frase (o, si no hay, en un espacio)
 * para que la lectura no se trabe a media palabra.
 */
export function splitForSpeech(text: string, max: number = SPEECH_CHUNK_CHARS): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const window = rest.slice(0, max);
    let cut = Math.max(window.lastIndexOf(". "), window.lastIndexOf("? "), window.lastIndexOf("! "));
    if (cut > max / 2) cut += 1;
    else {
      cut = window.lastIndexOf(" ");
      if (cut < max / 2) cut = max;
    }
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/**
 * Lee un texto en voz alta en el idioma de la app. Corta lo anterior.
 *
 * 0.1.117: `onEnd` (opcional) avisa cuando la lectura termina, se para o
 * falla, para que el botón «Escuchar» de cada respuesta vuelva a su estado.
 * Se llama una sola vez, también si no hay nada que leer o el TTS falla.
 *
 * `systemVoiceOnly`: lee con la voz del sistema aunque Kokoro esté. Lo usa
 * la práctica de RCP, cuyos avisos van al compás y no pueden esperar a
 * que se abra un modelo de 177 MB.
 */
/**
 * V-10: plazo del vigilante por trozo de la voz del sistema. Es
 * holgado a propósito, como el del motor Kokoro: un fijo amplio
 * más el triple de lo que el trozo tardaría a la velocidad más
 * lenta razonable (5 caracteres por segundo). Solo salta si el
 * motor de voz no avisa nunca.
 */
export function systemChunkWatchdogMs(chars: number): number {
  return 20_000 + chars * 200;
}

/** Sube con cada lectura y con cada «parar»: lo que se prepara y ve otro número, no suena. */
let speakGen = 0;

/**
 * V-3: ¿hay una lectura sonando (la de la generación vigente)? El
 * bucle de manos libres lo necesita: si otra lectura corta la
 * suya, su onEnd salta igual, y sin esta espera abría la escucha
 * con la otra lectura aún sonando.
 */
let speechBusy = false;
let speechIdleWaiters: Array<() => void> = [];

function noteSpeechIdle(): void {
  speechBusy = false;
  const waiters = speechIdleWaiters;
  speechIdleWaiters = [];
  for (const resolve of waiters) resolve();
}

/** La generación de lectura vigente (V-3). */
export function speakGeneration(): number {
  return speakGen;
}

/** Resuelve cuando la lectura vigente termina (o ya, si no suena ninguna). */
export function whenSpeechIdle(): Promise<void> {
  if (!speechBusy) return Promise.resolve();
  return new Promise((resolve) => {
    speechIdleWaiters.push(resolve);
  });
}

export async function speakAloud(
  text: string,
  onEnd?: () => void,
  opts: { systemVoiceOnly?: boolean; onVoice?: (v: VoiceUsed) => void } = {},
): Promise<void> {
  let ended = false;
  const genRef = { current: 0 };
  const end = () => {
    if (ended) return;
    ended = true;
    // Solo el fin de la lectura vigente libera a los que esperan
    // (V-3): el fin de una lectura cortada no marca reposo.
    if (genRef.current !== 0 && genRef.current === speakGen) noteSpeechIdle();
    onEnd?.();
  };
  const clean = cleanForSpeech(text);
  if (!clean) {
    end();
    return;
  }
  const gen = ++speakGen;
  genRef.current = gen;
  speechBusy = true;
  const lang = readingLanguage(clean, i18n.language);
  const report = (v: Omit<VoiceUsed, "lang">) => {
    try {
      opts.onVoice?.({ ...v, lang });
    } catch {
      // silencio-justificado: el aviso es informativo; nunca corta la lectura
    }
  };
  // Si se pidió parar (o empezó otra lectura) mientras esta se preparaba,
  // no suena nada: termina aquí.
  const stale = () => {
    if (gen === speakGen) return false;
    end();
    return true;
  };
  const speakWithSystemVoice = async (what: string = clean) => {
    const locale = speechLocaleFor(lang);
    const voice = await pickVoice(locale);
    if (stale()) return;
    // Auditoría 2026-12-15 (MF13): un trozo tras otro; parar o un error
    // en cualquiera termina la lectura entera.
    const chunks = splitForSpeech(what);
    // V-10: vigilante de la voz del sistema (Kokoro ya tiene el
    // suyo en su motor): si el motor de voz no devuelve nunca
    // ningún aviso de un trozo, la lectura se da por terminada en
    // vez de quedarse «Hablando» para siempre, con el modo
    // conversación esperando y la pantalla encendida.
    let chunkTimer: ReturnType<typeof setTimeout> | null = null;
    const clearChunkTimer = () => {
      if (chunkTimer !== null) {
        clearTimeout(chunkTimer);
        chunkTimer = null;
      }
    };
    const speakChunk = (i: number) => {
      clearChunkTimer();
      chunkTimer = setTimeout(() => {
        chunkTimer = null;
        end();
      }, systemChunkWatchdogMs(chunks[i].length));
      Speech.speak(chunks[i], {
        language: locale,
        voice,
        rate: 1.0,
        pitch: 1.0,
        onDone: () => {
          if (ended) return;
          clearChunkTimer();
          if (i + 1 < chunks.length) speakChunk(i + 1);
          else end();
        },
        onStopped: () => {
          clearChunkTimer();
          end();
        },
        onError: () => {
          clearChunkTimer();
          end();
        },
      });
    };
    speakChunk(0);
  };
  try {
    await Speech.stop();
    await kokoro.stop().catch(() => {}); // silencio-justificado: parar lo anterior es de mejor esfuerzo
    if (stale()) return;
    if (!opts.systemVoiceOnly) {
      // Pasada como usuario (2026-12-16): si Kokoro empieza y falla
      // antes de sonar (el audio no se abre, el foco se deniega), la
      // lectura ya no termina muda: sigue con la voz del sistema. Si ya
      // sonó algo, sigue desde la primera frase que no sonó entera
      // (auditoría en solo lectura, K-2), sin volver al principio.
      const onKokoroEnd = (e?: KokoroEnd) => {
        if (e?.outcome === "error" && gen === speakGen && !ended) {
          const rest = !e.played ? clean : (e.remainingText ?? "").trim();
          if (rest) {
            report({ engine: "system", reason: "kokoro-error" });
            void speakWithSystemVoice(rest).catch(() => end()); // silencio-justificado: sin voz del sistema, la lectura termina como antes y el texto sigue en pantalla
            return;
          }
        }
        end();
      };
      const k = await kokoro
        .speak(clean, kokoroLangFor(lang), onKokoroEnd)
        .catch(() => ({ started: false as const, reason: "speak-failed" as const })); // silencio-justificado: si Kokoro falla, lee la voz del sistema
      if (k.started) {
        report({ engine: "kokoro" });
        return;
      }
      if (k.reason === "cancelled" || stale()) {
        end();
        return;
      }
      report({ engine: "system", reason: k.reason });
    } else {
      report({ engine: "system" });
    }
    await speakWithSystemVoice();
  } catch {
    // TTS no disponible: se ignora en silencio, el texto sigue visible.
    end();
  }
}

/** Detiene la lectura en curso, sea con Kokoro o con la voz del sistema. */
export function stopSpeaking(): void {
  speakGen++;
  noteSpeechIdle();
  Speech.stop().catch(() => {});
  kokoro.stop().catch(() => {}); // silencio-justificado: como Speech.stop de arriba, parar es de mejor esfuerzo
}
