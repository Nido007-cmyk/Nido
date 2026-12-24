/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La voz Kokoro: lectura en voz alta con una voz neuronal, en el teléfono
 * y sin internet.
 *
 * Reglas, en la forma del dictado con Whisper (whisperDictation.ts):
 *  - El modelo y las voces son entradas del catálogo firmado (kind "tts"
 *    y "voice") y pasan por la puerta de confianza antes de abrirse.
 *  - El texto se pasa a fonemas aquí, en JS (phonemize.ts); al módulo
 *    nativo solo llegan números. Nada sale del teléfono.
 *  - Si no cabe en la memoria de ese momento, falta el modelo o la voz
 *    del idioma, o el módulo no está en este build, no se intenta: la
 *    lectura sigue con la voz del sistema (tts.ts).
 *  - El modelo se suelta tras un rato sin leer, para no ocupar memoria
 *    junto al modelo de chat más de lo justo.
 */

import type { EventSubscription } from "expo-modules-core";
import { MODEL_CATALOG, type CatalogModel } from "../../models/manifest";
import type { RamSnapshot } from "../../inference/ramBudget";
import type { KokoroLang } from "./numbers";

/** Lo que expone el módulo nativo NidoKokoro (modules/nido-kokoro). */
export interface KokoroNative {
  load(modelPath: string): Promise<void>;
  isLoaded(): Promise<boolean>;
  speak(requestId: string, utterances: number[][], voicePath: string, speed: number): Promise<void>;
  /**
   * K-11: como speak, pero la lectura queda abierta: empieza con las
   * primeras frases y espera las demás por `append`. Un nativo viejo no la
   * tiene y la lectura espera a tenerlo todo, como antes.
   */
  speakFirst?(requestId: string, utterances: number[][], voicePath: string, speed: number): Promise<void>;
  /** K-11: más frases para la lectura abierta `requestId`; `last` la cierra. Si ya no es la actual, no hace nada. */
  append?(requestId: string, utterances: number[][], last: boolean): Promise<void>;
  stop(): Promise<void>;
  unload(): Promise<void>;
  addListener(
    eventName: string,
    listener: (event: { requestId?: string; message?: string; played?: boolean; linesPlayed?: number }) => void,
  ): EventSubscription;
}

/**
 * Cómo acabó una lectura que sí empezó. `played` dice si llegó a sonar
 * algo: un fallo antes del primer sonido (el audio no se pudo abrir, el
 * foco se denegó, el modelo falló en la primera frase) deja a quien
 * llama leer el texto con la voz del sistema en vez de quedarse callado
 * (pasada como usuario, 2026-12-16).
 */
export interface KokoroEnd {
  outcome: "done" | "stopped" | "error";
  played: boolean;
  /**
   * Tras un fallo con algo ya sonado: el texto que faltaba por leer, desde
   * la primera frase que no llegó a sonar entera (auditoría en solo
   * lectura, 2026-12-16, K-2). Vacío o ausente: no hay nada que seguir
   * leyendo, o el nativo no dijo por dónde iba.
   */
  remainingText?: string;
}

/** El texto que falta tras `linesPlayed` frases enteras, sin repetir trozos. */
export function remainingTextAfter(pieces: readonly { text: string }[], linesPlayed: number): string {
  const out: string[] = [];
  // La frase a medias se repite entera: mejor oírla dos veces que perderla.
  for (let i = Math.max(0, linesPlayed); i < pieces.length; i++) {
    const t = pieces[i].text.trim();
    if (t && out[out.length - 1] !== t) out.push(t);
  }
  return out.join(" ");
}

/**
 * Memoria que se pide libre antes de abrir el modelo. Medida en un
 * ordenador con el mismo modelo (fp16) y el mismo ONNX Runtime de
 * escritorio: unos 433 MB entre abrirlo y la primera frase. Se redondea
 * hacia arriba; la cifra del teléfono puede variar.
 */
export const KOKORO_MEMORY_BYTES = 450 * 1000 * 1000;

/** Margen que se deja libre por encima del umbral de memoria baja. */
export const KOKORO_LIVE_MARGIN_BYTES = 128 * 1024 * 1024;

/** Tras este rato sin leer, el modelo se suelta. */
export const KOKORO_IDLE_UNLOAD_MS = 45_000;

/** Fallos seguidos tras los cuales Kokoro se aparta hasta reiniciar la app. */
export const KOKORO_SUSPEND_AFTER = 2;

/** El modelo Kokoro del catálogo (único de su tipo). */
export function kokoroModelAsset(): CatalogModel | undefined {
  return MODEL_CATALOG.find((m) => m.kind === "tts");
}

/** La voz Kokoro del catálogo para un idioma. */
export function kokoroVoiceAsset(lang: KokoroLang): CatalogModel | undefined {
  return MODEL_CATALOG.find((m) => m.kind === "voice" && m.id === `kokoro-voice-${lang}`);
}

/** Las voces Kokoro del catálogo, en el orden es, en, pt. */
export function kokoroVoiceAssets(): CatalogModel[] {
  return (["es", "en", "pt"] as const).map(kokoroVoiceAsset).filter((m): m is CatalogModel => m !== undefined);
}

/** Idioma de lectura para Kokoro según la app: es, en o pt; otro, ninguno. */
export function kokoroLangFor(appLanguage: string | null | undefined): KokoroLang | null {
  const l = (appLanguage ?? "").toLowerCase().split("-")[0];
  return l === "es" || l === "en" || l === "pt" ? l : null;
}

/**
 * ¿Cabe Kokoro AHORA? Si ya está abierto, sí. Si no, lo libre en este
 * momento, menos el umbral de memoria baja y un margen, debe cubrir la
 * memoria medida (o el fichero, si fuera mayor). Sin lectura de memoria,
 * no se arriesga: lee la voz del sistema.
 */
export function kokoroFitsNow(snapshot: RamSnapshot | null, modelBytes: number, alreadyLoaded: boolean): boolean {
  if (alreadyLoaded) return true;
  if (!snapshot || snapshot.availBytes == null || snapshot.lowMemThresholdBytes == null) return false;
  const room = snapshot.availBytes - snapshot.lowMemThresholdBytes - KOKORO_LIVE_MARGIN_BYTES;
  return room >= Math.max(KOKORO_MEMORY_BYTES, modelBytes);
}

/** Lo que el motor necesita de fuera (el teléfono en la app; dobles en los tests). */
export interface KokoroDeps {
  native: () => KokoroNative | null;
  /** Ruta del fichero de un activo (sin «file://»). */
  pathOf: (asset: CatalogModel) => string;
  /** Tamaño en disco, o null si no está. */
  sizeOf: (asset: CatalogModel) => Promise<number | null>;
  /** Lanza si el fichero no es el del catálogo firmado. */
  assertTrusted: (asset: CatalogModel) => Promise<void>;
  ramSnapshot: () => RamSnapshot | null;
  /** Texto → frases en números de Kokoro. */
  toUtterances: (text: string, lang: KokoroLang) => Promise<number[][]>;
  /**
   * Como toUtterances, pero cada frase con el trozo de texto del que sale
   * (para seguir con la voz del sistema si Kokoro falla a media lectura).
   * Sin él, el motor usa toUtterances y no sabe por dónde iba.
   */
  toPieces?: (
    text: string,
    lang: KokoroLang,
    opts?: { onFirst?: (first: { ids: number[]; text: string }[]) => void },
  ) => Promise<{ ids: number[]; text: string }[]>;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
}

async function defaultDeps(): Promise<KokoroDeps> {
  const FileSystem = await import("expo-file-system/legacy");
  const { requireOptionalNativeModule } = await import("expo-modules-core");
  const { assertTrustedModelFile, assetPath } = await import("../../models/modelTrust");
  const { readRamSnapshot } = await import("../../inference/ramBudget");
  const { textToUtterances } = await import("./phonemize");
  let native: KokoroNative | null | undefined;
  return {
    native: () => {
      if (native === undefined) native = requireOptionalNativeModule<KokoroNative>("NidoKokoro") ?? null;
      return native;
    },
    pathOf: (a) => assetPath(a).replace(/^file:\/\//, ""),
    sizeOf: async (a) => {
      const info = await FileSystem.getInfoAsync(assetPath(a)).catch(() => null); // silencio-justificado: sin fichero legible, Kokoro no lee y suena la voz del sistema
      return info?.exists && !info.isDirectory ? (info.size ?? 0) : null;
    },
    assertTrusted: assertTrustedModelFile,
    ramSnapshot: readRamSnapshot,
    toUtterances: async (text, lang) => (await textToUtterances(text, lang)).map((u) => u.ids),
    toPieces: async (text, lang, opts) =>
      (
        await textToUtterances(text, lang, {
          onFirst: opts?.onFirst ? (first) => opts.onFirst!(first.map((u) => ({ ids: u.ids, text: u.text }))) : undefined,
        })
      ).map((u) => ({ ids: u.ids, text: u.text })),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  };
}

/** Por qué Kokoro no lee una vez (la lectura sigue con la voz del sistema). */
export type KokoroSkip =
  | "no-language"
  | "no-native"
  | "no-model"
  | "no-voice"
  | "suspended"
  | "no-memory"
  | "untrusted"
  | "load-failed"
  | "nothing-to-say"
  | "speak-failed"
  // Se pidió parar (o llegó otra lectura) mientras esta se preparaba:
  // no suena nada, tampoco la voz del sistema.
  | "cancelled"
  // El modelo se soltó dos veces mientras se abría: esta vez lee la voz del sistema.
  | "unloaded";

export type KokoroStart = { started: true } | { started: false; reason: KokoroSkip };

/**
 * El motor: una lectura a la vez. Cada lectura lleva su número, y un
 * evento de una lectura vieja no puede cerrar la nueva.
 */
export class KokoroEngine {
  private deps: KokoroDeps | null;
  private depsPromise: Promise<KokoroDeps> | null = null;
  private subs: EventSubscription[] = [];
  private loadedPath: string | null = null;
  private idleTimer: unknown = null;
  private watchdog: unknown = null;
  private seq = 0;
  private current: { id: string; onEnd: (end: KokoroEnd) => void; pieces: { text: string }[] } | null = null;
  /** Sube con cada unload: una carga que termina después de soltar el modelo no lo da por abierto (K-1). */
  private unloads = 0;
  private failures = 0;
  /** Sube con cada lectura nueva y con cada «parar»: una lectura que se prepara y ve otro número, no suena. */
  private gen = 0;

  constructor(deps?: KokoroDeps) {
    this.deps = deps ?? null;
  }

  private async getDeps(): Promise<KokoroDeps> {
    if (this.deps) return this.deps;
    this.depsPromise ??= defaultDeps();
    this.deps = await this.depsPromise;
    return this.deps;
  }

  /** ¿Están el modelo y la voz de este idioma en el teléfono, con su tamaño exacto? */
  async isReady(lang: KokoroLang | null): Promise<boolean> {
    if (!lang) return false;
    const d = await this.getDeps();
    const model = kokoroModelAsset();
    const voice = kokoroVoiceAsset(lang);
    if (!model || !voice || !d.native()) return false;
    const [ms, vs] = await Promise.all([d.sizeOf(model), d.sizeOf(voice)]);
    return ms === model.sizeBytes && vs === voice.sizeBytes;
  }

  private listen(d: KokoroDeps, native: KokoroNative): void {
    if (this.subs.length > 0) return;
    const finish = (outcome: KokoroEnd["outcome"]) => (e: { requestId?: string; played?: boolean; linesPlayed?: number }) => {
      const cur = this.current;
      if (!cur || e.requestId !== cur.id) return;
      this.current = null;
      this.clearWatchdog(d);
      if (outcome !== "error") this.failures = 0;
      this.armIdle(d);
      if (outcome !== "error") return cur.onEnd({ outcome, played: true });
      // Un nativo viejo que no manda «played» cuenta como que sí sonó: así no se repite nada.
      const played = e.played !== false;
      const lines = typeof e.linesPlayed === "number" && Number.isInteger(e.linesPlayed) ? e.linesPlayed : null;
      cur.onEnd({
        outcome,
        played,
        ...(played && lines !== null ? { remainingText: remainingTextAfter(cur.pieces, lines) } : {}),
      });
    };
    this.subs.push(native.addListener("onKokoroDone", finish("done")));
    this.subs.push(native.addListener("onKokoroStopped", finish("stopped")));
    this.subs.push(
      native.addListener("onKokoroError", (e) => {
        if (this.current && e.requestId === this.current.id) this.failures++;
        finish("error")(e);
      }),
    );
  }

  private clearWatchdog(d: KokoroDeps): void {
    if (this.watchdog !== null) {
      d.clearTimer(this.watchdog);
      this.watchdog = null;
    }
  }

  /**
   * Vigilante de la lectura en curso. El nativo promete un evento de
   * cierre por lectura, pero si su hilo muere sin emitirlo (la caza de
   * errores 2026-12-16 cazó ese camino en el módulo, K-1, ya curado
   * también allí), esta capa no puede quedarse «hablando» para siempre:
   * el modo manos libres espera el onEnd para volver a escuchar. El
   * plazo es una cota muy holgada sobre la duración estimada de las
   * frases (unas 13 marcas por segundo de voz a velocidad 1; aquí se
   * cuentan 250 ms por marca más dos minutos), así que solo salta
   * cuando la lectura está muerta de verdad. Al saltar cuenta como
   * fallo, corta el nativo y cierra la lectura: la conversación sigue
   * con la voz del sistema.
   */
  private armWatchdog(d: KokoroDeps, native: KokoroNative, id: string, utterances: number[][], speed: number): void {
    this.clearWatchdog(d);
    const tokens = utterances.reduce((n, u) => n + u.length, 0);
    const ms = Math.round((tokens * 250) / Math.max(speed, 0.1)) + 120_000;
    this.watchdog = d.setTimer(() => {
      this.watchdog = null;
      const cur = this.current;
      if (!cur || cur.id !== id) return;
      this.current = null;
      this.failures++;
      void native.stop().catch(() => {}); // silencio-justificado: la lectura ya se dio por muerta
      this.armIdle(d);
      // Tras el plazo holgado ya sonó algo, o el silencio fue largo: no se repite.
      cur.onEnd({ outcome: "error", played: true });
    }, ms);
  }

  private armIdle(d: KokoroDeps): void {
    if (this.idleTimer !== null) d.clearTimer(this.idleTimer);
    this.idleTimer = d.setTimer(() => {
      this.idleTimer = null;
      if (this.current) return;
      void this.unload();
    }, KOKORO_IDLE_UNLOAD_MS);
  }

  /**
   * Intenta leer `text` con Kokoro. Si empieza, `onEnd` se llama una sola
   * vez al acabar, pararse o fallar, con cómo acabó (KokoroEnd). Si no
   * empieza, devuelve por qué y NO llama a onEnd: quien llama sigue con
   * la voz del sistema.
   */
  async speak(
    text: string,
    lang: KokoroLang | null,
    onEnd: (end: KokoroEnd) => void,
    opts: { speed?: number } = {},
  ): Promise<KokoroStart> {
    if (!lang) return { started: false, reason: "no-language" };
    if (this.failures >= KOKORO_SUSPEND_AFTER) return { started: false, reason: "suspended" };
    const gen = ++this.gen;
    const cancelled = () => gen !== this.gen;
    const d = await this.getDeps();
    if (cancelled()) return { started: false, reason: "cancelled" };
    const native = d.native();
    if (!native) return { started: false, reason: "no-native" };
    const model = kokoroModelAsset();
    const voice = kokoroVoiceAsset(lang);
    if (!model) return { started: false, reason: "no-model" };
    if (!voice) return { started: false, reason: "no-voice" };
    const [ms, vs] = await Promise.all([d.sizeOf(model), d.sizeOf(voice)]);
    if (cancelled()) return { started: false, reason: "cancelled" };
    if (ms !== model.sizeBytes) return { started: false, reason: "no-model" };
    if (vs !== voice.sizeBytes) return { started: false, reason: "no-voice" };

    const modelPath = d.pathOf(model);
    let loaded = this.loadedPath === modelPath;
    if (!kokoroFitsNow(d.ramSnapshot(), model.sizeBytes, loaded)) return { started: false, reason: "no-memory" };

    try {
      if (!loaded) await d.assertTrusted(model);
      await d.assertTrusted(voice);
    } catch {
      return { started: false, reason: "untrusted" };
    }

    if (cancelled()) return { started: false, reason: "cancelled" };
    // K-11: una respuesta larga ya no se prepara entera antes de la
    // primera palabra. Con un nativo que acepta la lectura abierta, se
    // empieza con los primeros trozos y el resto se sigue preparando
    // mientras suenan (appendRest); sin él, se espera a tenerlo todo.
    type Piece = { ids: number[]; text: string };
    const streams = !!(d.toPieces && native.speakFirst && native.append);
    let resolveHead: (p: Piece[]) => void = () => {};
    const headReady = new Promise<Piece[]>((r) => (resolveHead = r));
    const allReady: Promise<Piece[]> = (
      d.toPieces
        ? d.toPieces(text, lang, streams ? { onFirst: (first) => resolveHead(first) } : undefined)
        : d.toUtterances(text, lang).then((u) => u.map((ids) => ({ ids, text: "" })))
    ).catch(() => [] as Piece[]); // silencio-justificado: sin fonemas, la lectura sigue con la voz del sistema
    let pieces: Piece[];
    let rest: Promise<Piece[]> | null = null;
    if (streams) {
      const first = await Promise.race([
        headReady.then((p) => ({ p, all: false })),
        allReady.then((p) => ({ p, all: true })),
      ]);
      pieces = first.p.slice();
      if (!first.all) rest = allReady;
    } else {
      pieces = await allReady;
    }
    const utterances = pieces.map((p) => p.ids);
    if (cancelled()) return { started: false, reason: "cancelled" };
    if (utterances.length === 0) return { started: false, reason: "nothing-to-say" };

    // V-1: la foto de «cargado» es de antes de preparar los
    // fonemas, y el reposo pudo soltar el modelo durante esa
    // espera: se renueva aquí. Si se soltó, la rama de apertura
    // de K-1 lo vuelve a abrir; sin la renovación se saltaba la
    // carga y el nativo rechazaba con «model not loaded»,
    // contando como fallo de lectura.
    loaded = this.loadedPath === modelPath;
    if (!loaded) {
      try {
        // K-1 (auditoría en solo lectura, 2026-12-16): si se soltó el
        // modelo mientras se abría (el reposo, o hacer sitio a Whisper),
        // JS lo daba por abierto, la lectura fallaba con «model not
        // loaded» y dos de esas apartaban Kokoro hasta reiniciar. Se
        // vuelve a abrir una vez; si se suelta otra vez, esta lectura no
        // suena con Kokoro y no cuenta como fallo.
        let opened = false;
        for (let attempt = 0; attempt < 2 && !opened; attempt++) {
          const before = this.unloads;
          await native.load(modelPath);
          opened = this.unloads === before;
        }
        if (!opened) return { started: false, reason: "unloaded" };
        this.loadedPath = modelPath;
      } catch {
        this.failures++;
        this.loadedPath = null;
        return { started: false, reason: "load-failed" };
      }
      if (cancelled()) {
        this.armIdle(d);
        return { started: false, reason: "cancelled" };
      }
    }

    this.listen(d, native);
    if (this.idleTimer !== null) {
      d.clearTimer(this.idleTimer);
      this.idleTimer = null;
    }
    // Lo anterior se corta: su onEnd se llama aquí, porque el
    // onKokoroStopped que manda el nativo ya no casará con la lectura nueva.
    const prev = this.current;
    this.current = null;
    prev?.onEnd({ outcome: "stopped", played: true });
    this.seq += 1;
    const id = `k${this.seq}`;
    let ended = false;
    this.current = {
      id,
      pieces,
      onEnd: (end) => {
        if (ended) return;
        ended = true;
        onEnd(end);
      },
    };
    try {
      if (rest) await native.speakFirst!(id, utterances, d.pathOf(voice), opts.speed ?? 1);
      else await native.speak(id, utterances, d.pathOf(voice), opts.speed ?? 1);
      // VN-19 (auditoría del 23 dic): «parar» llegó mientras el nativo aún
      // preparaba esta lectura (V-6 la pasó a otro hilo). Aquí ya se dio por
      // parada (su onEnd se llamó en stop), pero el nativo pudo arrancarla
      // después: se le vuelve a pedir que pare. Si la sustituyó otra lectura,
      // no se toca: el nativo ya cortó esta al empezar aquella.
      if (this.current === null && cancelled()) {
        await native.stop().catch(() => {}); // silencio-justificado: la lectura ya se dio por terminada en stop
        return { started: true };
      }
      this.armWatchdog(d, native, id, utterances, opts.speed ?? 1);
      if (rest) void this.appendRest(d, native, id, rest, utterances, opts.speed ?? 1);
      return { started: true };
    } catch {
      if (this.current?.id === id) this.current = null;
      this.failures++;
      this.armIdle(d);
      return { started: false, reason: "speak-failed" };
    }
  }

  /**
   * K-11: cuando el resto de la respuesta está en fonemas, se lo pasa a la
   * lectura abierta y la cierra. Si esa lectura ya no es la actual (se paró
   * o la sustituyó otra), no se manda nada: el nativo ya la cortó. Si el
   * nativo no lo acepta, la lectura se da por fallida y la voz del sistema
   * sigue con lo que faltaba.
   */
  private async appendRest(
    d: KokoroDeps,
    native: KokoroNative,
    id: string,
    rest: Promise<{ ids: number[]; text: string }[]>,
    head: number[][],
    speed: number,
  ): Promise<void> {
    const all = await rest;
    const cur = this.current;
    if (!cur || cur.id !== id) return;
    const more = all.slice(head.length);
    cur.pieces.push(...more);
    const ids = more.map((p) => p.ids);
    try {
      await native.append!(id, ids, true);
    } catch {
      if (this.current !== cur) return;
      this.current = null;
      this.clearWatchdog(d);
      this.failures++;
      void native.stop().catch(() => {}); // silencio-justificado: la lectura ya se da por fallida aquí
      this.armIdle(d);
      cur.onEnd({ outcome: "error", played: true, remainingText: remainingTextAfter(cur.pieces, head.length) });
      return;
    }
    if (this.current === cur) this.armWatchdog(d, native, id, [...head, ...ids], speed);
  }

  /** ¿Se apartó Kokoro hasta reiniciar la app, tras fallos seguidos? */
  isSuspended(): boolean {
    return this.failures >= KOKORO_SUSPEND_AFTER;
  }

  /** ¿Hay una lectura de Kokoro sonando? */
  isSpeaking(): boolean {
    return this.current !== null;
  }

  /** Corta la lectura en curso (su onEnd se llama). */
  async stop(): Promise<void> {
    // Una lectura que aún se está preparando ya no sonará.
    this.gen++;
    const cur = this.current;
    if (!cur) return;
    const d = await this.getDeps();
    const native = d.native();
    // Se cierra aquí también: si el evento del nativo no llega, el botón
    // «Escuchar» no se queda pillado.
    this.current = null;
    this.clearWatchdog(d);
    cur.onEnd({ outcome: "stopped", played: true });
    if (this.deps) this.armIdle(this.deps);
    await native?.stop().catch(() => {}); // silencio-justificado: la lectura ya se dio por terminada arriba
  }

  /** Suelta el modelo y su memoria. */
  async unload(): Promise<void> {
    this.unloads++;
    const d = await this.getDeps();
    if (this.idleTimer !== null) {
      d.clearTimer(this.idleTimer);
      this.idleTimer = null;
    }
    const cur = this.current;
    this.current = null;
    cur?.onEnd({ outcome: "stopped", played: true });
    this.loadedPath = null;
    await d.native()?.unload().catch(() => {}); // silencio-justificado: soltar memoria es de mejor esfuerzo; la próxima lectura vuelve a abrirlo
  }
}

/** El motor de la app (uno por proceso). */
export const kokoroEngine = new KokoroEngine();
