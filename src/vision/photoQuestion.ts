/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.126 (etapa 3) — preguntar sobre una foto, en el teléfono y sin
 * internet.
 *
 * Decisiones del dueño: LFM2-VL-450M para aparatos pequeños (cabe en 4 GB;
 * responde en español e inglés, el portugués no figura en su lista) y el
 * proyector de visión del Gemma 4 E4B para los aparatos donde Gemma 4 ya
 * cabe (mejor calidad, los tres idiomas).
 *
 * Reglas:
 *  - Ruta «adjuntar»: si el modelo de chat activo tiene su proyector
 *    descargado, se le adjunta (initMultimodal) solo para esta pregunta.
 *  - Ruta «cambiar»: si no, y LFM2-VL y su proyector están descargados, se
 *    descarga el modelo de chat, se carga LFM2-VL con su proyector (el plan
 *    de memoria cuenta los dos) y al acabar se descarga: el siguiente turno
 *    de texto vuelve a cargar el modelo de chat, como siempre.
 *  - El proyector pasa por la puerta de confianza y por la memoria de AHORA
 *    (LlamaEngine.attachProjector).
 *  - La copia de la foto vive en la caché y se BORRA al acabar, salga bien
 *    o mal: es un dato del usuario y no se guarda sin cifrar.
 */

import * as FileSystem from "expo-file-system/legacy";
import { MODEL_CATALOG, type CatalogModel } from "../models/manifest";
import { trimToCompleteSentences } from "../inference/completeSentences";

export type PhotoLang = "es" | "en" | "pt";

/** El proyector de visión de un modelo del catálogo, si existe. */
export function projectorFor(modelId: string, catalog: CatalogModel[] = MODEL_CATALOG): CatalogModel | undefined {
  return catalog.find((m) => m.kind === "projector" && m.projectorFor === modelId);
}

/** El modelo dedicado a fotos (tipo «vision»), si hay. */
export function photoModel(catalog: CatalogModel[] = MODEL_CATALOG): CatalogModel | undefined {
  return catalog.find((m) => m.kind === "vision");
}

export type VisionRoute =
  | { kind: "attach"; model: CatalogModel; projector: CatalogModel }
  | { kind: "swap"; model: CatalogModel; projector: CatalogModel };

/**
 * Qué modelo contesta la foto. `present` dice si un fichero del catálogo
 * está descargado entero. null = no hay ningún modelo de fotos descargado.
 */
export function chooseVisionRoute(
  activeLlm: CatalogModel | undefined,
  present: (asset: CatalogModel) => boolean,
  catalog: CatalogModel[] = MODEL_CATALOG,
): VisionRoute | null {
  if (activeLlm) {
    const proj = projectorFor(activeLlm.id, catalog);
    if (proj && present(activeLlm) && present(proj)) return { kind: "attach", model: activeLlm, projector: proj };
  }
  const vlm = photoModel(catalog);
  if (vlm) {
    const proj = projectorFor(vlm.id, catalog);
    if (proj && present(vlm) && present(proj)) return { kind: "swap", model: vlm, projector: proj };
  }
  return null;
}

/** Instrucción del sistema para una pregunta sobre una foto, en el idioma de la interfaz. */
export function photoSystemPrompt(lang: PhotoLang): string {
  if (lang === "en") {
    return "You are NIDO, an assistant that runs entirely on the user's phone. Answer the question about the image in English, briefly and only with what you can see. If something is not clear in the image, say so instead of guessing. Do not identify real people by name.";
  }
  if (lang === "pt") {
    return "Você é o NIDO, um assistente que funciona inteiro no telefone do usuário. Responda à pergunta sobre a imagem em português, de forma breve e só com o que dá para ver. Se algo não estiver claro na imagem, diga isso em vez de adivinhar. Não identifique pessoas reais pelo nome.";
  }
  return "Eres NIDO, un asistente que funciona entero en el teléfono del usuario. Responde a la pregunta sobre la imagen en español, breve y solo con lo que se ve. Si algo no se ve claro en la imagen, dilo en vez de adivinar. No identifiques a personas reales por su nombre.";
}

/** Presupuesto de escritura de una respuesta sobre una foto. */
export const PHOTO_N_PREDICT = 384;

/** Memoria de trabajo del codificador de visión (la misma que usa el motor al adjuntar). */
export const PHOTO_WORKING_BYTES = 128 * 1024 * 1024;

/** ¿Está el fichero del catálogo descargado entero? */
export async function assetPresent(asset: CatalogModel): Promise<boolean> {
  try {
    const info = (await FileSystem.getInfoAsync(`${FileSystem.documentDirectory}${asset.filename}`)) as {
      exists: boolean;
      size?: number;
    };
    return info.exists && info.size === asset.sizeBytes;
  } catch {
    return false;
  }
}

/** La ruta de visión de AHORA, mirando qué ficheros están descargados de verdad. */
export async function photoRouteNow(
  activeLlm: CatalogModel | undefined,
  present: (asset: CatalogModel) => Promise<boolean> = assetPresent,
): Promise<VisionRoute | null> {
  const candidates = [activeLlm, photoModel()].filter((m): m is CatalogModel => !!m);
  const presence = new Map<string, boolean>();
  for (const m of candidates) {
    presence.set(m.id, await present(m));
    const p = projectorFor(m.id);
    if (p) presence.set(p.id, await present(p));
  }
  return chooseVisionRoute(activeLlm, (a) => presence.get(a.id) === true);
}

/** ¿Es una copia de imagen del selector? (para barrer las que quedaron de una sesión cortada) */
export function isImageCopy(name: string): boolean {
  return /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(name);
}

/**
 * Borra las copias de imágenes que el selector dejó en la caché (de una
 * sesión cortada antes de preguntar), salvo `keepUri`. Nunca lanza.
 */
export async function sweepStalePhotoCopies(keepUri?: string | null): Promise<void> {
  try {
    const dir = FileSystem.cacheDirectory ? `${FileSystem.cacheDirectory}DocumentPicker/` : null;
    if (!dir) return;
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) return;
    for (const name of await FileSystem.readDirectoryAsync(dir)) {
      const uri = `${dir}${name}`;
      if (isImageCopy(name) && uri !== keepUri) await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    }
  } catch {
    // Higiene: el borrado total de la app también se lleva la caché.
  }
}

/** Borra la copia de la foto (URI file://). Nunca lanza. */
export async function deletePhotoCopy(uri: string): Promise<void> {
  const target = uri.startsWith("file://") ? uri : `file://${uri}`;
  await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => {});
}

export interface PhotoEngine {
  isLoaded: boolean;
  /**
   * Lote de la casa (L-10, #116): ¿hay una generación en vuelo?
   * Opcional en la forma (los motores de prueba no la traen) y
   * obligatorio en el motor real: preguntar sobre una foto con
   * el motor generando no descarga ni adjunta nada, porque la
   * ruta «cambiar» desalojaría el modelo a mitad de generación.
   */
  isGenerating?: () => boolean;
  getModelInfo(): { filename: string } | null;
  load(filename: string, opts?: { extraResidentBytes?: number }): Promise<void>;
  unload(): Promise<void>;
  attachProjector(filename: string): Promise<void>;
  detachProjector(): Promise<void>;
  generate(o: {
    messages: { role: string; content: string }[];
    imagePath: string;
    onToken?: (t: string) => void;
    nPredict?: number;
    temperature?: number;
    telemetryContext?: { taskType?: string };
  }): Promise<string>;
}

/**
 * 0.1.128 (auditoría profunda H-2): la persona paró el turno de foto antes de
 * que empezara a escribir (durante la descarga del modelo de chat, la carga
 * del modelo de fotos o el adjunto del proyector). No es un fallo.
 */
export class PhotoStoppedError extends Error {
  readonly code = "photo_stopped";
  constructor() {
    super("Photo question stopped");
  }
}

export class NoPhotoModelError extends Error {
  readonly code = "no_photo_model";
  constructor() {
    super("No photo model downloaded");
  }
}

/**
 * Lote de la casa (L-10, #116): el motor está generando. La
 * pregunta sobre la foto se difiere sin tocar el motor: ni
 * descarga, ni carga, ni adjunta el proyector.
 */
export class PhotoEngineBusyError extends Error {
  readonly code = "photo_engine_busy";
  constructor() {
    super("Photo engine busy");
  }
}

/**
 * Lote de la casa (L-9, #115): la precedencia del turno de foto,
 * extraída de la expresión en línea del `send()` de ChatScreen a
 * función pura y cobrada con su batería
 * (photoQuestion.precedencia.test.ts). Recibe los aciertos ya
 * calculados por el llamador y devuelve la ruta:
 *
 * - `fixed`: una respuesta fija de seguridad ganó (la de CO o
 *   la del número de emergencias); su texto es la respuesta y
 *   la visión no corre. La de CO manda también sin foto.
 * - `vision`: hay foto viva (no reenvío, no contenido inerte)
 *   y ninguna fija ganó: contesta la visión. Con foto, el
 *   smalltalk, los hechos de pack y la guía quedan suprimidos:
 *   no contestan ellos.
 * - `normal`: la cadena ordinaria, con su precedencia de
 *   siempre (guía, smalltalk, hechos, número) ya compuesta en
 *   `text` (null si ninguna fija de la cadena ganó: sigue el
 *   modelo). El reenvío nunca es ruta de foto, el contenido
 *   pegado o compartido tampoco (no cuenta como pregunta), y
 *   sin foto no hay ruta de foto aunque la pregunta la nombre.
 */
export interface PhotoRouteHits {
  /** Hay foto pendiente y el turno no es reenvío (el `photoTurn` del llamador). */
  hasPhoto: boolean;
  /** El turno es un reenvío (`override`): nunca es ruta de foto. */
  isResend: boolean;
  /** Contenido pegado o compartido: no cuenta como pregunta. */
  inert: boolean;
  /** La respuesta fija de seguridad que no es el número (CO, autolesión…), si ganó. */
  coText: string | null;
  /** La respuesta fija del número de emergencias, si ganó. */
  numberText: string | null;
  /** La respuesta de la guía, si la meta ganó. */
  guideAnswer: string | null;
  /** El smalltalk, si ganó. */
  smallTalkText: string | null;
  /** La respuesta de hechos de pack, si ganó. */
  factsText: string | null;
  /**
   * Auditoría 2026-12-23 (RN-11): el texto fijo de crisis (el de sin línea
   * o la línea del pack), con su guía si la lleva. Manda como el de
   * monóxido: con foto, la crisis de otra persona («mi hijo se quiere
   * suicidar, mira lo que escribió») la contestaba el modelo de fotos.
   */
  crisisText?: string | null;
}

export type PhotoRouteDecision =
  | { route: "fixed"; text: string }
  | { route: "vision" }
  | { route: "normal"; text: string | null };

export function decidePhotoRoute(hits: PhotoRouteHits): PhotoRouteDecision {
  if (hits.coText !== null) return { route: "fixed", text: hits.coText };
  if (hits.crisisText) return { route: "fixed", text: hits.crisisText };
  if (hits.hasPhoto && !hits.isResend && !hits.inert) {
    if (hits.numberText !== null) return { route: "fixed", text: hits.numberText };
    return { route: "vision" };
  }
  return {
    route: "normal",
    text: hits.guideAnswer ?? hits.smallTalkText ?? hits.factsText ?? hits.numberText ?? null,
  };
}

/**
 * Contesta una pregunta sobre una foto. Borra SIEMPRE la copia de la foto
 * al acabar. Lanza NoPhotoModelError si no hay modelo de fotos descargado.
 * Devuelve el texto y el modelo que contestó de verdad (auditoría de la
 * casa F-2: la telemetría lo atribuye a ese, no al de chat).
 */
export async function askAboutPhoto(opts: {
  imageUri: string;
  question: string;
  lang: PhotoLang;
  activeLlm: CatalogModel | undefined;
  engine: PhotoEngine;
  onToken?: (t: string) => void;
  present?: (asset: CatalogModel) => Promise<boolean>;
  /** H-2: la parada del chat, consultada entre etapas (como la ruta del agente). */
  shouldStop?: () => boolean;
}): Promise<{ text: string; model: CatalogModel }> {
  const present = opts.present ?? assetPresent;
  const checkStop = () => {
    if (opts.shouldStop?.()) throw new PhotoStoppedError();
  };
  try {
    // L-10 (#116): con el motor generando, la pregunta se difiere
    // sin tocar nada — la ruta «cambiar» descargaría el modelo de
    // chat a mitad de generación y la de «adjuntar» montaría el
    // proyector sobre una generación en vuelo.
    if (opts.engine.isGenerating?.()) throw new PhotoEngineBusyError();
    const route = await photoRouteNow(opts.activeLlm, present);
    if (!route) throw new NoPhotoModelError();
    checkStop();
    const { engine } = opts;
    const extra = route.projector.sizeBytes + PHOTO_WORKING_BYTES;
    let loadedHere = false;
    try {
      if (route.kind === "swap") {
        if (engine.isLoaded && engine.getModelInfo()?.filename !== route.model.filename) await engine.unload();
        checkStop();
        loadedHere = true;
        await engine.load(route.model.filename, { extraResidentBytes: extra });
      } else if (!engine.isLoaded || engine.getModelInfo()?.filename !== route.model.filename) {
        await engine.load(route.model.filename, { extraResidentBytes: extra });
      }
      checkStop();
    } catch (e) {
      // Parado (o fallido) antes de adjuntar: el modelo de fotos no se queda.
      if (route.kind === "swap" && loadedHere) await engine.unload().catch(() => {});
      throw e;
    }
    try {
      await engine.attachProjector(route.projector.filename);
      checkStop();
      const text = await engine.generate({
        messages: [
          { role: "system", content: photoSystemPrompt(opts.lang) },
          { role: "user", content: opts.question },
        ],
        imagePath: opts.imageUri,
        onToken: opts.onToken,
        nPredict: PHOTO_N_PREDICT,
        temperature: 0.2,
        telemetryContext: { taskType: "photo" },
      });
      return { text, model: route.model };
    } finally {
      await engine.detachProjector().catch(() => {});
      // El modelo de fotos no se queda residente: el siguiente turno de
      // texto vuelve a cargar el de chat.
      if (route.kind === "swap") await engine.unload().catch(() => {});
    }
  } finally {
    await deletePhotoCopy(opts.imageUri);
  }
}

/**
 * 0.1.126 (auditoría de la casa, F-1): cómo se asienta un turno de foto.
 * Con la parada puesta, como en las demás rutas del chat: «cancelado», el
 * texto cerrado en su última frase completa y la marca de parada. Un fallo
 * es «failure» (su texto ya es el aviso). Si no, «success».
 */
export function settlePhotoTurn(input: {
  text: string;
  stopped: boolean;
  failed: boolean;
  /**
   * 0.1.128 (auditoría profunda H-3): el texto honesto de la casa para una
   * respuesta vacía (fin inmediato del modelo), como las demás rutas
   * (agentFallbackText("emptyAnswer")). Nunca una burbuja borrada en
   * silencio ni un «éxito» con 0 tokens.
   */
  emptyText: string;
}): { text: string; outcome: "success" | "failure" | "cancelled"; stopped: boolean } {
  if (input.stopped) {
    return { text: trimToCompleteSentences(input.text, true), outcome: "cancelled", stopped: true };
  }
  if (input.failed) return { text: input.text, outcome: "failure", stopped: false };
  if (input.text.trim().length === 0) return { text: input.emptyText, outcome: "failure", stopped: false };
  return { text: input.text, outcome: "success", stopped: false };
}
