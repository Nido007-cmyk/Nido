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
import { prepareForSystemVoice, stripWebAddresses } from "./kokoro/normalize";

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
  return otherScriptLocale(text) ?? detectTextLang(text) ?? (appLanguage ?? "");
}

/**
 * V-12: escrituras que la voz NIDO no lee, con el locale que se le pide a
 * la voz del sistema. Antes un texto en árabe o en hebreo se mandaba al
 * motor del teléfono con el locale es-MX, que lo leía mal o callaba, y
 * sin la voz NIDO instalada nadie avisaba. Rangos de Unicode, sin
 * propiedades de escritura (el motor de JS del teléfono no las promete).
 */
const OTHER_SCRIPTS: Array<[RegExp, string]> = [
  [/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g, "ar"],
  [/[\u0590-\u05FF\uFB1D-\uFB4F]/g, "he-IL"],
  [/[\u0400-\u04FF]/g, "ru-RU"],
  [/[\u0370-\u03FF\u1F00-\u1FFF]/g, "el-GR"],
  [/[\u3040-\u30FF]/g, "ja-JP"],
  [/[\uAC00-\uD7AF\u1100-\u11FF]/g, "ko-KR"],
  [/[\u3400-\u4DBF\u4E00-\u9FFF]/g, "zh-CN"],
  [/[\u0900-\u097F]/g, "hi-IN"],
  [/[\u0980-\u09FF]/g, "bn-IN"],
  [/[\u0B80-\u0BFF]/g, "ta-IN"],
  [/[\u0E00-\u0E7F]/g, "th-TH"],
  [/[\u0530-\u058F]/g, "hy-AM"],
  [/[\u10A0-\u10FF]/g, "ka-GE"],
  [/[\u1200-\u137F]/g, "am-ET"],
];
const OTHER_SCRIPT_LOCALES = new Set(OTHER_SCRIPTS.map(([, l]) => l));

/**
 * El locale de la escritura de un texto que no está en letras latinas, o
 * null. Manda la mayoría de las letras: una respuesta en español con una
 * palabra árabe citada sigue siendo español. Con kana y kanji juntos es
 * japonés.
 */
export function otherScriptLocale(text: string): string | null {
  const sample = text.length > 4000 ? text.slice(0, 4000) : text;
  const latin = (sample.match(/[A-Za-z\u00C0-\u024F]/g) ?? []).length;
  let best: string | null = null;
  let bestCount = 0;
  let total = 0;
  for (const [re, locale] of OTHER_SCRIPTS) {
    const n = (sample.match(re) ?? []).length;
    total += n;
    if (n > bestCount) {
      best = locale;
      bestCount = n;
    }
  }
  if (!best || total <= latin) return null;
  if (best === "zh-CN" && /[\u3040-\u30FF]/.test(sample)) return "ja-JP";
  return best;
}

/**
 * Con qué voz sonó una lectura. `reason` dice por qué no fue la voz NIDO
 * (Kokoro) cuando no lo fue; `lang`, el idioma en que se leyó.
 */
export interface VoiceUsed {
  engine: "kokoro" | "system";
  /** V-12: «other-script», el texto está en una escritura que la voz NIDO no lee. */
  reason?: KokoroSkip | "speak-failed" | "kokoro-error" | "other-script" | "no-system-voice";
  lang: string;
}

export function speechLocaleFor(appLanguage: string | null | undefined): string {
  const base = (appLanguage ?? "").toLowerCase().split("-")[0];
  // V-12: una escritura que NIDO no lee va con su propio locale.
  if (!SPEECH_LOCALES[base] && appLanguage && OTHER_SCRIPT_LOCALES.has(appLanguage)) return appLanguage;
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

/**
 * Elige la mejor voz del idioma de lectura disponible en el dispositivo.
 * `none`: el motor del teléfono no dio ninguna voz (pruebas de tableta,
 * 2026-12-24: sin motor enlazado, Android contesta «not bound to TTS
 * engine», la lectura no suena y el botón seguía en «Parar» sin decir
 * nada). Se sigue intentando leer: un motor antiguo puede no listar voces
 * y leer igual.
 */
async function pickVoice(locale: string): Promise<{ voice?: string; none: boolean }> {
  const cached = voiceCache.get(locale);
  if (cached !== undefined) return { voice: cached, none: false };
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const pick = chooseVoice(voices, locale);
    if (pick) voiceCache.set(locale, pick);
    return { voice: pick ?? undefined, none: voices.length === 0 };
  } catch {
    return { voice: undefined, none: true };
  }
}

/**
 * Lo que nunca se lee (VN-9): el razonamiento del modelo y los bloques de
 * código, también sin cerrar (la respuesta se cortó o aún llega). Se quita
 * del texto ENTERO antes de partirlo en párrafos: un <think> o un bloque
 * de código de varios párrafos no se reconoce dentro de cada trozo, y sus
 * párrafos del medio se leían en voz alta.
 */
export function stripUnspoken(text: string): string {
  let s = text;
  // Un modelo puede razonar más de una vez; cada pasada quita un bloque.
  for (let i = 0; i < 8; i++) {
    const next = stripThinking(s);
    if (next === s) break;
    s = next;
  }
  return s
    .replace(/```[\s\S]*?(?:```|$)/g, "\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Limpia markdown y bloques de código antes de leer. */
export function cleanForSpeech(text: string): string {
  // Auditoría 0.1.93: el razonamiento de un modelo que razona
  // (<think>…</think>) se leía en voz alta entero antes de la respuesta.
  // En pantalla va plegado; en voz no se lee. Un razonamiento sin cerrar
  // (se quedó sin respuesta) no se lee tampoco.
  // VN-10: el enlace de Markdown se queda con su texto ANTES de quitar
  // direcciones, y una dirección no se lee ni entre paréntesis ni sin
  // «https://». VN-3: «>» y «~» solo son marcas al principio de una línea
  // (una cita) o en pareja («~~tachado~~»): «> 39 °C» y «~5 mg» llegan a
  // la voz con su signo, que la normalización pasa a palabras. «#» solo
  // es marca de título al principio de una línea: «#23-45» es un número.
  return stripUnspoken(text)
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, "")
    .replace(/^[ \t]*(?:>[ \t]?)+/gm, "")
    .replace(/~~/g, "")
    .replace(/~(?!\s?[-−]?\d)/g, "")
    .replace(/[<>](?!=?\s?[-−]?\d)/g, "")
    .replace(/[*_]/g, "")
    .replace(/(^|\s)#+(?=\s|$)/g, "$1")
    .split("\n")
    .map((line) => stripWebAddresses(line))
    .join("\n")
    .replace(/\n{2,}/g, ". ")
    // Un párrafo que ya acababa en pausa no lleva otro punto.
    .replace(/([.!?:;,…])\. /g, "$1 ")
    .replace(/\s{2,}/g, " ")
    // Lo quitado (una dirección entre paréntesis) no deja un espacio ante la pausa.
    .replace(/ ([.,;:!?])/g, "$1")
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

/** V-3 + V-15: una cadena de párrafos viva cuenta como lectura sonando. */
function chainSpeaking(): boolean {
  return activeSpeechChain !== null && !activeSpeechChain.cancelled;
}

function noteSpeechIdle(): void {
  speechBusy = false;
  // V-3 + V-15: el hueco entre dos párrafos de una cadena no es
  // reposo: sin esto, quien esperaba (el bucle de manos libres)
  // abría la escucha al acabar el primer párrafo, con el segundo a
  // punto de sonar. Los que esperan se sueltan al acabar la cadena.
  if (chainSpeaking()) return;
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
  if (!speechBusy && !chainSpeaking()) return Promise.resolve();
  return new Promise((resolve) => {
    speechIdleWaiters.push(resolve);
  });
}

/**
 * V-15: los párrafos de un texto, cada uno con su idioma de
 * lectura. El idioma se detecta párrafo a párrafo; un párrafo
 * sin veredicto (corto) hereda el del vecino detectado más
 * cercano, y si ninguno lo tiene, el del texto entero. Párrafos
 * seguidos del mismo idioma se juntan: la mayoría de los textos
 * dan un solo tramo y se leen como siempre.
 */
export function speechSegments(
  text: string,
  appLanguage: string | null | undefined,
): { text: string; lang: string }[] {
  const paras = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  if (paras.length <= 1) return [{ text, lang: readingLanguage(text, appLanguage) }];
  const whole = readingLanguage(text, appLanguage);
  const detected = paras.map((p) => detectTextLang(p));
  const langs = paras.map((_p, i) => {
    if (detected[i]) return detected[i]!;
    for (let j = i - 1; j >= 0; j--) if (detected[j]) return detected[j]!;
    for (let j = i + 1; j < paras.length; j++) if (detected[j]) return detected[j]!;
    return whole;
  });
  const out: { text: string; lang: string }[] = [];
  for (let i = 0; i < paras.length; i++) {
    const last = out[out.length - 1];
    if (last && last.lang === langs[i]) last.text += "\n\n" + paras[i];
    else out.push({ text: paras[i], lang: langs[i] });
  }
  return out;
}

/** La cadena de párrafos en curso (V-15): una lectura nueva o un «parar» la cancelan. */
let activeSpeechChain: { cancelled: boolean } | null = null;

export async function speakAloud(
  text: string,
  onEnd?: () => void,
  /** `language`: el idioma ya se sabe (traductor cara a cara); no se adivina por el texto. */
  opts: { systemVoiceOnly?: boolean; onVoice?: (v: VoiceUsed) => void; language?: string } = {},
): Promise<void> {
  // Una lectura nueva cancela la cadena de párrafos anterior.
  if (activeSpeechChain) activeSpeechChain.cancelled = true;
  // VN-9: el razonamiento y el código salen del texto entero, antes
  // de partirlo en párrafos.
  const spoken = stripUnspoken(text);
  const clean = cleanForSpeech(spoken);
  if (!clean) {
    onEnd?.();
    return;
  }
  if (opts.language) return speakAloudWhole(clean, onEnd, opts, opts.language);
  // V-15: los párrafos se sacan del texto crudo y se limpian uno
  // a uno (cleanForSpeech funde los saltos dobles en «. », así que
  // del texto limpio ya no se pueden recuperar).
  const cleanedParas = spoken
    .split(/\n{2,}/)
    .map((p) => cleanForSpeech(p))
    .filter((p) => p.length > 0);
  const segments =
    cleanedParas.length > 1
      ? speechSegments(cleanedParas.join("\n\n"), i18n.language)
      : [{ text: clean, lang: readingLanguage(clean, i18n.language) }];
  if (segments.length <= 1) {
    return speakAloudWhole(clean, onEnd, opts, segments[0]?.lang ?? i18n.language);
  }
  // V-15: una respuesta mezclada se lee párrafo a párrafo, cada
  // uno con su fonética, en orden; el fin se avisa una sola vez.
  const chain = { cancelled: false };
  activeSpeechChain = chain;
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    if (activeSpeechChain === chain) activeSpeechChain = null;
    // Fin de la cadena: ahora sí es reposo, salvo que ya suene otra.
    if (!speechBusy) noteSpeechIdle();
    onEnd?.();
  };
  for (const seg of segments) {
    if (chain.cancelled) break;
    await new Promise<void>((resolve) => {
      // El tramo se lee con la limpieza de siempre (saltos a «. »).
      void speakAloudWhole(seg.text.replace(/\n{2,}/g, ". "), resolve, opts, seg.lang);
    });
  }
  end();
}

async function speakAloudWhole(
  clean: string,
  onEnd?: () => void,
  opts: { systemVoiceOnly?: boolean; onVoice?: (v: VoiceUsed) => void; language?: string } = {},
  fallbackLang: string | null | undefined = undefined,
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
  if (!clean) {
    end();
    return;
  }
  const gen = ++speakGen;
  genRef.current = gen;
  speechBusy = true;
  const lang = opts.language ?? readingLanguage(clean, fallbackLang ?? i18n.language);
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
    const { voice, none } = await pickVoice(locale);
    if (stale()) return;
    if (none) report({ engine: "system", reason: "no-system-voice" });
    // VN-3, VN-5: el motor del teléfono lee las cifras solo, pero «988»
    // como cantidad y «< 2» o «½» a su manera: le llegan ya resueltos.
    const readLang = kokoroLangFor(lang);
    const prepared = readLang ? prepareForSystemVoice(what, readLang) : what;
    // Auditoría 2026-12-15 (MF13): un trozo tras otro; parar o un error
    // en cualquiera termina la lectura entera.
    const chunks = splitForSpeech(prepared);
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
    if (OTHER_SCRIPT_LOCALES.has(lang)) {
      // V-12: la voz NIDO no lee esta escritura; lee la del sistema con
      // el locale de la escritura, y la pantalla lo dice.
      report({ engine: "system", reason: "other-script" });
    } else if (!opts.systemVoiceOnly) {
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
  // V-15: parar también cancela la cadena de párrafos en curso.
  if (activeSpeechChain) activeSpeechChain.cancelled = true;
  noteSpeechIdle();
  Speech.stop().catch(() => {});
  kokoro.stop().catch(() => {}); // silencio-justificado: como Speech.stop de arriba, parar es de mejor esfuerzo
}
