/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.125 (etapa 3) — dictado con Whisper, en el teléfono y sin internet.
 *
 * Decisiones del dueño: modelo «base» multilingüe (unos 148 MB: el
 * catálogo fija sizeBytes 147.951.465; la decisión se dijo como «~145 MB»)
 * y «Whisper primero, Android de respaldo». PocketPal usa whisper.rn para lo mismo;
 * NIDO lo hace con sus propias reglas:
 *  - El modelo es una entrada del catálogo firmado y pasa
 *    por la puerta de confianza antes de abrirse (assertTrustedModelFile).
 *  - Se carga solo para transcribir y se libera al acabar: en un aparato
 *    de 4 GiB no comparte memoria con el modelo de chat más de lo justo.
 *  - Si no cabe en la memoria de ese momento, no se intenta: el dictado
 *    cae al reconocedor de Android en el teléfono (whisperFitsNow).
 *  - El audio se graba a un WAV en la caché (módulo nativo voice-input)
 *    y se BORRA en cuanto termina la transcripción, salga bien o mal.
 */

import * as FileSystem from "expo-file-system/legacy";
import { MODEL_CATALOG, type CatalogModel } from "../models/manifest";
import type { RamSnapshot } from "../inference/ramBudget";
import { plainNumbers } from "../translate/numberWords";
import { talkLang } from "../translate/talkLang";
import type { TalkLang } from "../translate/translate";

/**
 * Parakeet (NVIDIA) también escribe lo que se dice, y whisper.rn lo trae dentro:
 * no hace falta otra librería. No pide idioma ni guía, y solo trabaja lo que dura
 * la grabación; Whisper calcula siempre treinta segundos, aunque se diga «sí».
 */
export const isParakeet = (m: Pick<CatalogModel, "id">): boolean => m.id.startsWith("parakeet");

/** Parakeet escribe los números con letras y, en inglés, «to day». Se dejan como los escribe cualquiera. */
export const parakeetText = (text: string, lang: TalkLang): string =>
  plainNumbers(lang === "en" ? text.replace(/\b(to) (day|night|morrow)\b/gi, "$1$2") : text, lang);

/** Los modelos de dictado del catálogo, el más preciso primero. Con estar descargados, el dictado los toma. */
export function whisperAssets(): CatalogModel[] {
  return MODEL_CATALOG.filter((m) => m.kind === "speech").sort((a, b) => b.sizeBytes - a.sizeBytes);
}

/**
 * Por debajo de esto manda el modelo ligero aunque el preciso esté descargado y
 * quepa: ahí la espera sería larga. Un
 * teléfono «de 6 GB» declara unos 5,5 GiB.
 */
export const WHISPER_PRECISE_MIN_RAM_BYTES = 5.2 * 1024 ** 3;

/**
 * El modelo descargado con el que dictar ahora: el preciso si el teléfono va
 * sobrado; si no, el ligero. VN-13: `slow` son los modelos que en este
 * teléfono no acabaron a tiempo; se dejan de lado mientras quede otro.
 */
export function whisperToUse(installed: readonly CatalogModel[], snapshot: RamSnapshot | null, slow: readonly string[] = []): CatalogModel | null {
  const pool = installed.some((m) => !slow.includes(m.id)) ? installed.filter((m) => !slow.includes(m.id)) : installed;
  const roomy = (snapshot?.totalRamBytes ?? 0) >= WHISPER_PRECISE_MIN_RAM_BYTES;
  const bySize = roomy ? pool : [...pool].sort((a, b) => a.sizeBytes - b.sizeBytes);
  // Parakeet acierta más y tarda menos: si está y cabe, va delante en cualquier teléfono.
  const order = [...bySize.filter(isParakeet), ...bySize.filter((m) => !isParakeet(m))];
  return order.find((m) => whisperFitsNow(snapshot, m)) ?? null;
}

/** Tope de una grabación: Whisper trabaja en ventanas de 30 s. */
export const WHISPER_MAX_RECORD_MS = 30_000;

/**
 * Memoria que necesita whisper.cpp «base» en total (pesos + búferes de
 * trabajo): ~388 MB según la tabla de memoria del README de whisper.cpp
 * (base: 142 MiB en disco, ~388 MB de memoria). Se usa la cifra publicada
 * entera, no solo el tamaño del fichero.
 */
export const WHISPER_BASE_MEMORY_BYTES = 388 * 1000 * 1000;
/**
 * La de «small» cuantizado: medida, no publicada. 485 MB de pico con la misma
 * búsqueda que usa la app (whisper.cpp 1.9.6, 2026-12-22), y un cuarto más.
 */
export const WHISPER_SMALL_MEMORY_BYTES = 610 * 1000 * 1000;

/** La de Parakeet v3 Q4_K: 543 MB de pico, medidos el 2026-12-29 con frases de personas de unos diez segundos, y un cuarto más. */
export const PARAKEET_MEMORY_BYTES = 680 * 1000 * 1000;

/** Margen que se deja libre por encima del umbral de memoria baja. */
export const WHISPER_LIVE_MARGIN_BYTES = 128 * 1024 * 1024;

/**
 * ¿Cabe Whisper AHORA? Lo libre en este momento, menos el umbral de
 * memoria baja de Android y un margen, debe cubrir la memoria publicada
 * de whisper.cpp base (o el fichero, si fuera mayor). Sin lectura de
 * memoria, no se arriesga (false → reconocedor de Android).
 */
export function whisperFitsNow(snapshot: RamSnapshot | null, model: Pick<CatalogModel, "id" | "sizeBytes">): boolean {
  if (!snapshot || snapshot.availBytes == null || snapshot.lowMemThresholdBytes == null) return false;
  const room = snapshot.availBytes - snapshot.lowMemThresholdBytes - WHISPER_LIVE_MARGIN_BYTES;
  const works = isParakeet(model) ? PARAKEET_MEMORY_BYTES : model.id === "whisper-base" ? WHISPER_BASE_MEMORY_BYTES : WHISPER_SMALL_MEMORY_BYTES;
  return room >= Math.max(works, model.sizeBytes);
}

/** Idioma para Whisper según la interfaz: es/en/pt fijos; el resto, autodetección. */
export function whisperLanguageFor(uiLanguage: string | undefined | null): "es" | "en" | "pt" | "auto" {
  const l = (uiLanguage ?? "").slice(0, 2).toLowerCase();
  return l === "es" || l === "en" || l === "pt" ? l : "auto";
}

/**
 * V-11: el texto fantasma que Whisper base escribe entero cuando
 * lo que grabó no era voz (silencio, un golpe, ruido): frases de
 * cierre de vídeo que el modelo aprendió de sus datos. Si TODA la
 * salida es una de ellas, no se dijo nada. Dentro de un dictado
 * más largo no se toca: la persona puede dictar esa frase.
 */
const WHISPER_PHANTOMS: ReadonlySet<string> = new Set([
  "thank you for watching",
  "thanks for watching",
  "thank you for watching and please subscribe",
  "please subscribe",
  "subtitles by the amara org community",
  "subtitles by amara org",
  "gracias por ver",
  "gracias por ver el video",
  "gracias por ver el vídeo",
  "obrigado por assistir",
  "obrigado por assistir ao video",
  "obrigado por assistir ao vídeo",
]);

/**
 * Lo que Whisper «oyó antes» de la persona: le dice qué clase de frases
 * vienen (órdenes y preguntas), con sus tildes y sus números. Solo hay guía en
 * los tres idiomas de NIDO. Sin voz, Whisper puede repetir una frase de la
 * guía (echoesGuide). VN-11: casi todas son frases que alguien sí dice
 * («Hola, NIDO.», «Enciende la luz del patio.»), así que repetir la guía solo
 * se toma por eco cuando la grabación apenas tuvo voz. Cuánto ayuda la guía:
 * scripts/dictation-bench.py, con sus resultados en
 * eval/dictation/results.json. Al cambiarla hay que repetirlo.
 */
export const WHISPER_GUIDE: Record<"es" | "en" | "pt", string> = {
  es: "Hola, NIDO. Recuérdame pagar la luz el viernes a las 9 y 20. Avísame en una hora y cuarto. Pon una alarma a las 7 menos 10. Anota: llevar el coche azul al taller. Borra la nota del garaje. Abre Telegram y Spotify. Enciende la luz del patio. Baja el volumen al 3. Llama a mi tía Lupe. Mándale un mensaje a Laura Ibarra. Muéstrame los recordatorios del domingo. ¿Cuánto es 15 por 47? ¿Quién fue Rosario Castellanos? ¿Cómo se hace el arroz con leche?",
  en: "Hello, NIDO. Remind me to pay the electric bill on Friday at 9:20. Let me know in an hour and a quarter. Set an alarm for 10 to 7. Note: take the blue car to the shop. Delete the garage note. Open Telegram and Spotify. Turn on the patio light. Turn the volume down to 3. Call my aunt Lucy. Text Laura Ibarra. Show me Sunday's reminders. What is 15 times 47? Who was Rosario Castellanos? How do I make rice pudding?",
  pt: "Olá, NIDO. Me lembre de pagar a luz na sexta-feira às 9 e 20. Me avise em uma hora e quinze. Coloque um alarme para as 7 e 10. Anote: levar o carro azul à oficina. Apague a nota da garagem. Abra o Telegram e o Spotify. Ligue a luz do quintal. Abaixe o volume para 3. Ligue para a minha tia Lúcia. Mande uma mensagem para a Laura Ibarra. Mostre os lembretes de domingo. Quanto é 15 vezes 47? Quem foi Rosario Castellanos? Como se faz arroz-doce?",
};

/**
 * Candidatos que Whisper sigue a la vez antes de quedarse con una frase, según lo
 * que mejor midió en cada idioma. Son palabras mal escritas de cada cien (WER) con
 * las frases que se le dicen a NIDO: con cinco candidatos en vez de uno, el español
 * baja de 24,2 a 18,8 y el portugués de 32,5 a 26,7; el inglés no mejora (3,0 con
 * uno, 3,7 con cinco). Lo vigila dictationResults.test.ts.
 */
export const WHISPER_BEAM: Record<"es" | "en" | "pt" | "auto", number> = { es: 5, en: 1, pt: 5, auto: 5 };

const words = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * VN-11: el pico de una grabación por debajo del cual no hubo voz clara
 * (−30 dBFS). La voz cerca del teléfono pasa de sobra; el ruido de un
 * cuarto se queda debajo. Con ese audio, repetir la guía es un eco.
 */
export const WHISPER_ECHO_MAX_PEAK = 1036;

/**
 * Sin voz, Whisper puede repetir la guía: una de sus frases entera, o un trozo
 * que coge de dos. VN-11: como casi todas son frases que alguien dice de
 * verdad, solo cuenta como eco si la grabación apenas tuvo voz (`weakVoice`)
 * o si repite tres frases enteras de la guía o más, que nadie dicta seguidas.
 */
export function echoesGuide(text: string, opts: { weakVoice?: boolean } = {}): boolean {
  const said = words(text);
  if (said === "") return false;
  return Object.values(WHISPER_GUIDE).some((g) => {
    const sentences = g.split(/(?<=[.?]) /).map(words);
    const echo = sentences.includes(said) || ` ${words(g)} `.includes(` ${said} `);
    if (!echo) return false;
    const whole = sentences.filter((s) => ` ${said} `.includes(` ${s} `)).length;
    return whole >= 3 || opts.weakVoice === true;
  });
}

/**
 * Limpia la salida de Whisper: quita marcas de no-habla que el modelo
 * escribe entre corchetes o paréntesis ([BLANK_AUDIO], (música), [Música])
 * y espacios sobrantes. Una salida que solo era eso queda vacía.
 */
export function cleanWhisperText(raw: string | null | undefined, audio: { peak?: number } = {}): string {
  if (!raw) return "";
  const cleaned = raw
    .replace(/\[[^\]]{1,40}\]/g, " ")
    .replace(/\((?:m[uú]sica|music|música|aplausos|applause|risas|laughter|silencio|silence|ruido|noise)\)/gi, " ")
    // «Recuerda me llamar a mamá»: así lo escribe Whisper, y no se entendía como orden.
    // VN-12: solo ante un infinitivo o «que» («recuerda me comprar pan»), y no
    // tras un artículo: «Con la cuerda me hice un torniquete» habla de una
    // cuerda, y «Recuerda, me duele el pecho» es un síntoma, no una orden.
    .replace(
      /(?<!\p{L})(?<!\b(?:la|una|esa|esta|mi|tu|su|de|con|otra|cada|sin|por)\s)(?:re)?cu[eé]rda[, ]+me(?=[ ,]+(?:que\b|\p{L}+(?:ar|er|ir|ír)(?:lo|la|los|las|le|les|se)?(?!\p{L})))[, ]*/giu,
      (m) => (/^\p{Lu}/u.test(m) ? "Recuérdame " : "recuérdame "),
    )
    .replace(/\s+/g, " ")
    .trim();
  const weakVoice = audio.peak !== undefined && audio.peak < WHISPER_ECHO_MAX_PEAK;
  if (echoesGuide(cleaned, { weakVoice })) return "";
  // V-11: texto fantasma conocido, entero, fuera.
  const normalized = cleaned
    .toLowerCase()
    .replace(/[¡!¿?.,;:"«»“”'’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return WHISPER_PHANTOMS.has(normalized) ? "" : cleaned;
}

/**
 * 0.1.125 (auditoría de la casa, E-1): fallos seguidos a partir de los
 * cuales Whisper se aparta en este aparato y versión de la app.
 */
export const WHISPER_SUSPEND_AFTER = 2;

/** ¿Está Whisper apartado por fallos seguidos en esta versión de la app? */
export function whisperSuspended(record: { count: number; appVersion: string } | null, appVersion: string): boolean {
  return record !== null && record.appVersion === appVersion && record.count >= WHISPER_SUSPEND_AFTER;
}

/**
 * VN-13: los modelos que en este teléfono pasaron del tope de tiempo, en esta
 * versión de la app. Solo cuentan en la versión en que se anotaron (una
 * versión nueva puede traer un Whisper más rápido).
 */
export function whisperSlowIn(record: { ids: string[]; appVersion: string } | null, appVersion: string): string[] {
  return record && record.appVersion === appVersion ? record.ids : [];
}

/** El registro tras un tope superado: añade el modelo en la misma versión, empieza de nuevo en otra. */
export function afterWhisperSlow(record: { ids: string[]; appVersion: string } | null, id: string, appVersion: string) {
  const ids = whisperSlowIn(record, appVersion);
  return { ids: ids.includes(id) ? ids : [...ids, id], appVersion };
}

/** El registro tras un fallo: suma en la misma versión, empieza de 1 en otra. */
export function afterWhisperFailure(record: { count: number; appVersion: string } | null, appVersion: string) {
  return { count: record && record.appVersion === appVersion ? record.count + 1 : 1, appVersion };
}

/** ¿Es un WAV temporal del dictado? (para barrer los que quedaron de una sesión cortada). */
export function isDictationWav(name: string): boolean {
  return /^dictation-\d+\.wav$/.test(name);
}

/** Ruta del WAV temporal de una sesión de dictado (en la caché, que el borrado total elimina). */
export function dictationWavPath(cacheDir: string, now: number = Date.now()): string {
  return `${cacheDir}dictation-${now}.wav`;
}

/**
 * Lo más que se espera a Whisper. Una grabación de 30 s puede pasar de medio
 * minuto en un teléfono lento; al minuto y medio ya no es lentitud. Se para y
 * sigue el reconocedor de Android, como con cualquier otro fallo.
 */
export const WHISPER_MAX_TRANSCRIBE_MS = 90_000;

/** Whisper no acabó en WHISPER_MAX_TRANSCRIBE_MS: lento, no roto (VN-13). */
export class WhisperTimeoutError extends Error {
  constructor() {
    super(`whisper: not finished after ${WHISPER_MAX_TRANSCRIBE_MS / 1000} s`);
    this.name = "WhisperTimeoutError";
  }
}
/** Lo que se le da para parar cuando se le pide. */
const WHISPER_STOP_MS = 5_000;

interface WhisperContext {
  transcribe: (path: string, o: Record<string, unknown>) => { stop: () => Promise<void>; promise: Promise<{ result: string; language?: string }> };
  release: () => Promise<void>;
}
export interface WhisperRuntime {
  initWhisper: (o: { filePath: string }) => Promise<WhisperContext>;
  initParakeet?: (o: { filePath: string; useGpu: boolean }) => Promise<WhisperContext>;
}

/**
 * En una charla se habla cada pocos segundos: abrir el modelo en cada frase
 * hacía esperar a las dos personas. Se abre mientras alguien habla y se queda
 * abierto hasta coolWhisper(), que llama quien lo pidió al cerrar.
 */
let warm: { id: string; context: Promise<WhisperContext> } | null = null;
let warmBusy: Promise<unknown> = Promise.resolve();

export const warmWhisperId = (): string | null => warm?.id ?? null;

async function openWhisper(asset: CatalogModel, given?: WhisperRuntime): Promise<WhisperContext> {
  const { assertTrustedModelFile } = await import("../models/modelTrust");
  await assertTrustedModelFile(asset);
  const runtime: WhisperRuntime = given ?? ((await import("whisper.rn/index")) as unknown as WhisperRuntime);
  const filePath = `${FileSystem.documentDirectory}${asset.filename}`;
  return isParakeet(asset) && runtime.initParakeet ? runtime.initParakeet({ filePath, useGpu: false }) : runtime.initWhisper({ filePath });
}

export function warmWhisper(asset: CatalogModel, runtime?: WhisperRuntime): void {
  if (warm?.id === asset.id) return;
  void coolWhisper();
  const mine = { id: asset.id, context: openWhisper(asset, runtime) };
  warm = mine;
  mine.context.catch(() => { // silencio-justificado: si no abre, transcribeWithWhisper lo intenta de nuevo y ahí el error se dice
    if (warm === mine) warm = null;
  });
}

/** Suelta el modelo que quedó abierto, cuando acabe lo que esté haciendo. */
export async function coolWhisper(): Promise<void> {
  const old = warm;
  warm = null;
  if (!old) return;
  await within(warmBusy, WHISPER_MAX_TRANSCRIBE_MS);
  const context = await old.context.catch(() => null); // silencio-justificado: no llegó a abrirse, no hay nada que soltar
  if (context) await within(context.release(), WHISPER_STOP_MS);
}

/** Espera a que acabe, bien o mal, pero no más de `ms`. */
async function within(p: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([p.then(() => {}, () => {}), new Promise<void>((r) => (timer = setTimeout(r, ms)))]); // silencio-justificado: aquí solo cuenta que haya acabado
  clearTimeout(timer);
}

/** Lenguas que Whisper confunde con el español y el portugués en una frase corta. */
const LIKE_SPANISH: ReadonlySet<string> = new Set(["es", "pt", "gl", "ca", "it", "oc", "la", "ro", "fr", "eu"]);

/**
 * Whisper elige entre un centenar de lenguas, y en una frase corta el español le
 * suena a gallego. En una charla solo hay dos: gana la única de su familia. Con
 * español y portugués a la vez no se sabe (null).
 */
export function closestLang(heard: string, among: readonly string[]): string | null {
  if (!heard || heard === "auto") return null;
  const family = among.filter((l) => LIKE_SPANISH.has(l) === LIKE_SPANISH.has(heard));
  return family.length === 1 ? family[0]! : null;
}

/** Espera a Whisper hasta que acaba, hasta que lo cortan (null) o hasta su tope (lanza). */
async function finishOrStop<T>(promise: Promise<T>, stop: () => Promise<void>, signal?: AbortSignal): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const cut = new Promise<"cut" | "late">((resolve) => {
    timer = setTimeout(() => resolve("late"), WHISPER_MAX_TRANSCRIBE_MS);
    onAbort = () => resolve("cut");
    signal?.addEventListener("abort", onAbort);
  });
  try {
    const first = await Promise.race([promise.then((value) => ({ value })), cut]);
    if (typeof first === "object") return first.value;
    // Parar es pedirlo: el motor lo mira entre cálculo y cálculo. Si ni así
    // responde, no se le espera más.
    await within(stop().then(() => promise), WHISPER_STOP_MS);
    if (first === "late") throw new WhisperTimeoutError();
    return null;
  } finally {
    clearTimeout(timer);
    if (onAbort) signal?.removeEventListener("abort", onAbort);
  }
}

/**
 * Transcribe el WAV con Whisper y lo borra SIEMPRE al acabar. Devuelve el
 * texto limpio ("" si no se dijo nada, o si `signal` lo cortó). Lanza si
 * Whisper falla o no acaba a tiempo: quien llama decide el respaldo.
 */
export async function transcribeWithWhisper(
  wavPath: string,
  asset: CatalogModel,
  opts: {
    uiLanguage?: string | null;
    threads?: number;
    runtime?: WhisperRuntime;
    signal?: AbortSignal;
    peak?: number;
    keepWav?: boolean;
    /** Las lenguas de la charla: Whisper dice cuál oyó, y si no es ninguna se vuelve a oír en la que más se le parece. */
    among?: readonly string[];
    onLanguage?: (language: string) => void;
  } = {},
): Promise<string> {
  try {
    // El que quedó abierto de la frase anterior, si es el mismo; si no abrió, uno nuevo.
    const kept = warm?.id === asset.id ? await warm.context.catch(() => null) : null; // silencio-justificado: se abre otro justo debajo, y si tampoco puede, lanza
    const ctx = kept ?? (await openWhisper(asset, opts.runtime));
    let failed = true;
    const work = (async () => {
      const lang = whisperLanguageFor(opts.uiLanguage);
      // whisper.cpp abre una ruta del sistema de ficheros, sin «file://».
      const path = wavPath.replace(/^file:\/\//, "");
      const hear = (l: typeof lang) => {
        const { stop, promise } = ctx.transcribe(path, {
          language: l,
          translate: false,
          ...(l === "auto" ? {} : { prompt: WHISPER_GUIDE[l] }),
          ...(WHISPER_BEAM[l] > 1 ? { beamSize: WHISPER_BEAM[l] } : {}),
          maxThreads: Math.max(1, Math.min(4, opts.threads ?? 4)),
        });
        return finishOrStop(promise, stop, opts.signal);
      };
      if (opts.signal?.aborted) return "";
      if (isParakeet(asset)) {
        const { stop, promise } = ctx.transcribe(path, { maxThreads: Math.max(1, Math.min(4, opts.threads ?? 4)) });
        const heard = await finishOrStop(promise, stop, opts.signal);
        failed = false;
        if (opts.signal?.aborted) return "";
        const text = cleanWhisperText(heard?.result, { peak: opts.peak });
        // No dice en qué lengua oyó: se sabe por lo que escribió. Si no se puede saber, decide quien llama.
        const spoken = opts.among && text ? talkLang(text, opts.among) : null;
        if (spoken) opts.onLanguage?.(spoken);
        const wrote = spoken ?? (lang === "auto" ? null : lang);
        return wrote === "es" || wrote === "en" || wrote === "pt" ? parakeetText(text, wrote) : text;
      }
      let result = await hear(opts.among ? "auto" : lang);
      if (opts.among && result && !opts.signal?.aborted) {
        const heard = (result.language ?? "").slice(0, 2).toLowerCase();
        if (opts.among.includes(heard)) opts.onLanguage?.(heard);
        else {
          // Ni una ni otra: se vuelve a oír en la de las dos que más se le parece.
          const near = closestLang(heard, opts.among) ?? opts.uiLanguage;
          result = await hear(whisperLanguageFor(near));
          opts.onLanguage?.(whisperLanguageFor(near));
        }
      }
      failed = false;
      return opts.signal?.aborted ? "" : cleanWhisperText(result?.result, { peak: opts.peak });
    })();
    if (kept) warmBusy = work.catch(() => {}); // silencio-justificado: el error lo recibe quien espera a `work`; aquí solo se espera a que acabe
    try {
      return await work;
    } finally {
      // Uno que falló o se colgó no se guarda para la frase siguiente.
      if (!kept) await within(ctx.release(), WHISPER_STOP_MS);
      else if (failed) await coolWhisper();
    }
  } finally {
    // deleteAsync de expo solo acepta URIs: una ruta desnuda fallaría en
    // silencio y el audio se quedaría en la caché. Con `keepWav` (VN-13)
    // lo borra quien llama, tras probar con el modelo ligero.
    if (!opts.keepWav) {
      const uri = wavPath.startsWith("file://") ? wavPath : `file://${wavPath}`;
      await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    }
  }
}
