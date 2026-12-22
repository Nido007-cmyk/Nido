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

/** Los modelos de dictado del catálogo, el más preciso primero. Con estar descargados, el dictado los toma. */
export function whisperAssets(): CatalogModel[] {
  return MODEL_CATALOG.filter((m) => m.kind === "speech").sort((a, b) => b.sizeBytes - a.sizeBytes);
}

/**
 * Por debajo de esto manda el modelo ligero aunque el preciso esté descargado y
 * quepa: ahí la espera sería larga (condición de la casa, 2026-12-22). Un
 * teléfono «de 6 GB» declara unos 5,5 GiB.
 */
export const WHISPER_PRECISE_MIN_RAM_BYTES = 5.2 * 1024 ** 3;

/** El modelo descargado con el que dictar ahora: el preciso si el teléfono va sobrado; si no, el ligero. */
export function whisperToUse(installed: readonly CatalogModel[], snapshot: RamSnapshot | null): CatalogModel | null {
  const roomy = (snapshot?.totalRamBytes ?? 0) >= WHISPER_PRECISE_MIN_RAM_BYTES;
  const order = roomy ? installed : [...installed].sort((a, b) => a.sizeBytes - b.sizeBytes);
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
  const works = model.id === "whisper-base" ? WHISPER_BASE_MEMORY_BYTES : WHISPER_SMALL_MEMORY_BYTES;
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
 * vienen (órdenes y preguntas), con sus tildes y sus números. Medido con 200
 * frases dictadas (2026-12-22): junto con una búsqueda más ancha, las palabras
 * mal escritas bajan de 27,7 a 21,3 % en español, de 7,2 a 5,5 % en inglés y
 * de 26,1 a 19,1 % en portugués, por 0,2 s más en la máquina de pruebas.
 */
export const WHISPER_GUIDE: Record<"es" | "en" | "pt", string> = {
  es: "Hola, NIDO. Recuérdame pagar la luz el viernes a las 9. Avísame en una hora. Anota: llevar el coche al taller. ¿Cuánto es 15 por 4? ¿Quién fue Frida Kahlo? ¿Cómo se hace el arroz?",
  en: "Hello, NIDO. Remind me to pay the electric bill on Friday at 9. Let me know in an hour. Note: take the car to the shop. What is 15 times 4? Who was Frida Kahlo? How do I make rice?",
  pt: "Olá, NIDO. Me lembre de pagar a luz na sexta-feira às 9. Me avise em uma hora. Anote: levar o carro à oficina. Quanto é 15 vezes 4? Quem foi Frida Kahlo? Como se faz arroz?",
};
export const WHISPER_BEAMS = 5;

const words = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * Sin voz, Whisper puede repetir la guía. Una frase suelta de ella sí se puede
 * dictar («¿quién fue Frida Kahlo?»); el saludo o dos seguidas, no.
 */
export function echoesGuide(text: string): boolean {
  const said = words(text);
  return said !== "" && Object.values(WHISPER_GUIDE).some((g) => {
    const sentences = g.split(/(?<=[.?]) /).map(words);
    if (said === sentences[0]) return true;
    return ` ${words(g)} `.includes(` ${said} `) && !sentences.some((s) => ` ${s} `.includes(` ${said} `));
  });
}

/**
 * Limpia la salida de Whisper: quita marcas de no-habla que el modelo
 * escribe entre corchetes o paréntesis ([BLANK_AUDIO], (música), [Música])
 * y espacios sobrantes. Una salida que solo era eso queda vacía.
 */
export function cleanWhisperText(raw: string | null | undefined): string {
  if (!raw) return "";
  const cleaned = raw
    .replace(/\[[^\]]{1,40}\]/g, " ")
    .replace(/\((?:m[uú]sica|music|música|aplausos|applause|risas|laughter|silencio|silence|ruido|noise)\)/gi, " ")
    // «Recuerda me llamar a mamá»: así lo escribe Whisper, y no se entendía como orden.
    .replace(/(?<!\p{L})(?:re)?cu[eé]rda[, ]+me(?=[ ,]+\p{L})[, ]*/giu, (m) => (/^\p{Lu}/u.test(m) ? "Recuérdame " : "recuérdame "))
    .replace(/\s+/g, " ")
    .trim();
  if (echoesGuide(cleaned)) return "";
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

export interface WhisperRuntime {
  initWhisper: (o: { filePath: string }) => Promise<{
    transcribe: (path: string, o: Record<string, unknown>) => { promise: Promise<{ result: string }> };
    release: () => Promise<void>;
  }>;
}

/**
 * Transcribe el WAV con Whisper y lo borra SIEMPRE al acabar. Devuelve el
 * texto limpio ("" si no se dijo nada). Lanza si Whisper falla: quien
 * llama decide el respaldo.
 */
export async function transcribeWithWhisper(
  wavPath: string,
  asset: CatalogModel,
  opts: { uiLanguage?: string | null; threads?: number; runtime?: WhisperRuntime } = {},
): Promise<string> {
  try {
    const { assertTrustedModelFile } = await import("../models/modelTrust");
    await assertTrustedModelFile(asset);
    const runtime: WhisperRuntime = opts.runtime ?? ((await import("whisper.rn/index")) as unknown as WhisperRuntime);
    const ctx = await runtime.initWhisper({ filePath: `${FileSystem.documentDirectory}${asset.filename}` });
    try {
      const lang = whisperLanguageFor(opts.uiLanguage);
      // whisper.cpp abre una ruta del sistema de ficheros, sin «file://».
      const { promise } = ctx.transcribe(wavPath.replace(/^file:\/\//, ""), {
        language: lang,
        translate: false,
        beamSize: WHISPER_BEAMS,
        ...(lang === "auto" ? {} : { prompt: WHISPER_GUIDE[lang] }),
        maxThreads: Math.max(1, Math.min(4, opts.threads ?? 4)),
      });
      const result = await promise;
      return cleanWhisperText(result?.result);
    } finally {
      await ctx.release().catch(() => {});
    }
  } finally {
    // deleteAsync de expo solo acepta URIs: una ruta desnuda fallaría en
    // silencio y el audio se quedaría en la caché.
    const uri = wavPath.startsWith("file://") ? wavPath : `file://${wavPath}`;
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}
