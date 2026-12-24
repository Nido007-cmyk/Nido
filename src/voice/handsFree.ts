/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Modo conversación (manos libres): hablar con NIDO sin tocar la pantalla.
 *
 * Un toque lo abre y desde ahí todo va solo: NIDO escucha, la grabación se
 * para sola cuando acabas la frase (VoiceVad.kt en el módulo voice-input),
 * la respuesta se genera como cualquier otra, NIDO la lee en voz alta (con
 * Kokoro si está, si no con la voz del sistema) y vuelve a escuchar.
 * Nunca escucha mientras habla: así no se oye a sí mismo.
 *
 * Termina:
 *  - con el botón «Terminar» (si NIDO está pensando, también corta esa
 *    respuesta, como el botón de parar);
 *  - si dices solo una frase de parada («terminar», «parar», «adiós»…);
 *  - tras dos escuchas seguidas en las que nadie habló;
 *  - si algo necesita un toque (un botón de llamada, un chip que confirmar):
 *    lee la respuesta, avisa y se cierra, porque un toque es lo que el
 *    modo no hace por ti;
 *  - si paras la respuesta, si falla, si falta el permiso del micrófono,
 *    o si la app pasa a segundo plano.
 *
 * Todo pasa en el teléfono: escuchar es el mismo dictado de siempre
 * (Whisper o el reconocedor del teléfono) y hablar es la misma lectura.
 *
 * Este archivo no importa nada nativo: la pantalla le da las piezas
 * (HandsFreeDeps) y las pruebas le dan piezas falsas.
 */

import type { VoiceEvent } from "./VoiceInput";
import { dictationProblem } from "./speechLanguage";

export type HandsFreeState = "idle" | "listening" | "thinking" | "speaking";

export type HandsFreeEndReason =
  | "user"
  | "stopPhrase"
  | "silence"
  | "needsTap"
  | "stopped"
  | "failed"
  | "micDenied"
  | "background"
  | "unmount";

/** Lo que dejó un turno, visto desde la conversación. */
export type HandsFreeTurn =
  | { kind: "answer"; text: string }
  | { kind: "needsTap"; text: string }
  | { kind: "stopped" }
  | { kind: "failed" }
  | { kind: "none" };

/** Avisos que el modo dice en voz alta (la pantalla da el texto traducido). */
export type HandsFreeNotice =
  | "goodbye"
  | "silence"
  | "needsTap"
  | "failed"
  | "micDenied"
  | "listenFailed"
  | "languageMissing"
  // VN-16: el dictado de NIDO está descargado pero no dictó (memoria, pausa, fallo).
  | "languageMissingMemory"
  | "languageMissingSuspended"
  | "languageMissingFailed";

export interface HandsFreeDeps {
  /** Una escucha que termina sola (startListening con handsFree). */
  listen(onEvent: (event: VoiceEvent) => void): Promise<string | null>;
  /** Corta la escucha en curso sin usar lo grabado. */
  cancelListen(): Promise<void>;
  /** Envía lo dicho como un mensaje y resuelve cuando el turno termina. */
  submit(text: string): Promise<HandsFreeTurn>;
  /** Lee en voz alta y resuelve cuando la lectura acaba o se para. */
  speak(text: string): Promise<void>;
  stopSpeaking(): void;
  /**
   * H-8: corta el turno que se está generando. Se llama cuando la persona
   * pulsa «Terminar» mientras NIDO piensa: sin esto la respuesta seguía
   * generándose y, con la lectura automática encendida, se leía en voz alta
   * cuando el modo ya estaba cerrado.
   */
  stopThinking?(): void;
  /** Texto del aviso, en el idioma de la app. */
  notice(key: HandsFreeNotice): string;
  /** Antes de cada escucha (por ejemplo, soltar memoria para Whisper). */
  prepareToListen?(): Promise<void>;
  /** Pantalla encendida mientras dure. */
  keepAwake(on: boolean): void;
  onState(state: HandsFreeState): void;
  onEnd?(reason: HandsFreeEndReason): void;
  wait?(ms: number): Promise<void>;
}

/** Pausa entre hablar y volver a escuchar (que el altavoz se calle del todo). */
export const HANDS_FREE_GAP_MS = 300;
/** Escuchas seguidas sin voz que cierran el modo. */
export const HANDS_FREE_MAX_MISSES = 2;

/** ¿Hay una conversación manos libres abierta? (La lectura automática se aparta.) */
let activeCount = 0;
export function isHandsFreeActive(): boolean {
  return activeCount > 0;
}

/** Quita tildes, signos y espacios de más, y pasa a minúsculas. */
export function normalizeUtterance(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Frases de parada en es, en y pt. Solo cuentan si son TODO lo que dijiste
 * (con «vale», «ok», «gracias» o «por favor» alrededor): «para qué sirve
 * esto» es una pregunta, no una parada. Van juntas porque el idioma de lo
 * dicho no siempre es el de la app.
 */
const STOP_PHRASES = new Set([
  // es (H-9: ninguna palabra suelta que sea también respuesta corriente.
  // «para» es de las palabras más comunes del dictado, «sal» es ambigua,
  // «fin» y «cierra» contestan a una pregunta («¿cómo acaba?», «¿abro o
  // cierro?») y «pare» es también subjuntivo («que pare la lluvia»).
  // Quedan «parar», «párate», «salir» y «cerrar», órdenes de cierre sin
  // otro uso corriente, y las frases largas)
  "terminar", "termina", "terminamos", "parar", "parate", "basta", "salir",
  "adios", "se acabo", "ya esta", "eso es todo", "nada mas", "hasta luego",
  "cerrar", "deja de escuchar", "termina la conversacion", "terminar conversacion",
  // en (H-9: «end» suelto es una respuesta, «the end?»; queda «end conversation»)
  "stop", "exit", "quit", "goodbye", "bye", "bye bye", "that's all", "thats all",
  "that's it", "thats it", "stop listening", "end conversation", "end the conversation",
  // pt (H-9: «pare» suelto también es subjuntivo en español; queda «pode parar»)
  "sair", "tchau", "chega", "encerrar", "encerra", "acabou", "e so isso", "so isso",
  "terminar a conversa", "pode parar",
]);
const FILLERS = new Set([
  "vale", "ok", "okay", "bueno", "ya", "pues", "nido", "oye", "gracias", "muchas", "por", "favor",
  "thanks", "thank", "you", "please", "well", "hey", "obrigado", "obrigada", "entao", "certo",
]);

const STOP_MAX_WORDS = Math.max(...[...STOP_PHRASES].map((p) => p.split(" ").length));

/**
 * V-11: un «gracias» suelto (o «thank you», «obrigado»). Es lo que Whisper
 * más se inventa con ruido, y en el modo conversación entraba como
 * mensaje: el modelo contestaba sin que nadie hubiera dicho nada. Si la
 * persona lo dijo de verdad, no se pierde nada por no mandarlo: el modo
 * sigue escuchando como tras un silencio.
 */
const COURTESY = new Set(["gracias", "muchas", "thanks", "thank", "you", "obrigado", "obrigada", "muito", "nido", "ok", "vale"]);
const COURTESY_CORE = new Set(["gracias", "thanks", "thank", "obrigado", "obrigada"]);
export function isCourtesyOnly(text: string): boolean {
  const words = normalizeUtterance(text).split(" ").filter(Boolean);
  if (words.length === 0 || words.length > 4) return false;
  return words.every((w) => COURTESY.has(w)) && words.some((w) => COURTESY_CORE.has(w));
}

export function isStopPhrase(text: string): boolean {
  const words = normalizeUtterance(text).split(" ").filter(Boolean);
  // Se prueba cada ventana que sale de quitar relleno de los extremos,
  // nunca del medio. Probar solo la ventana más recortada dejaba fuera
  // «ya está»: «ya» es relleno y se comía el principio de la frase
  // antes de comparar (caza de errores de la casa, 2026-12-16, V-3).
  let lead = 0;
  while (lead < words.length && FILLERS.has(words[lead])) lead++;
  let tail = words.length;
  while (tail > 0 && FILLERS.has(words[tail - 1])) tail--;
  // Ninguna frase pasa de STOP_MAX_WORDS. Sin este tope, un «you you you…»
  // (lo que Whisper se inventa con ruido) probaba millones de ventanas y
  // congelaba la app: 3,6 s con 4.000 letras, 8 minutos con 20.000.
  for (let a = 0; a <= Math.min(lead, words.length - 1); a++) {
    for (let b = Math.max(a + 1, tail); b <= Math.min(words.length, a + STOP_MAX_WORDS); b++) {
      if (STOP_PHRASES.has(words.slice(a, b).join(" "))) return true;
    }
  }
  return false;
}

/** Lo mínimo que hace falta de un mensaje para saber cómo acabó el turno. */
export interface TurnMessage {
  role: "user" | "assistant";
  text: string;
  stopped?: boolean;
  failed?: boolean;
  timedOut?: boolean;
  calls?: readonly unknown[];
}

/**
 * Cómo acabó el turno: la última respuesta nueva (desde `countBefore`), y
 * si hay un chip esperando un toque (`staged`), eso manda.
 */
export function turnOutcome(messages: readonly TurnMessage[], countBefore: number, staged: boolean): HandsFreeTurn {
  if (staged) return { kind: "needsTap", text: "" };
  for (let i = messages.length - 1; i >= Math.max(0, countBefore); i--) {
    const m = messages[i];
    if (m.role !== "assistant") continue;
    if (m.stopped) return { kind: "stopped" };
    if (m.failed || m.timedOut) return { kind: "failed" };
    if (m.calls && m.calls.length > 0) return { kind: "needsTap", text: m.text };
    return m.text.trim() ? { kind: "answer", text: m.text } : { kind: "none" };
  }
  return { kind: "none" };
}

export interface HandsFreeSession {
  /** Corta desde fuera: el botón Terminar, segundo plano, salir de la pantalla. */
  end(reason?: HandsFreeEndReason): void;
  isActive(): boolean;
  /** Resuelve cuando la conversación termina, por la razón que sea. */
  done: Promise<HandsFreeEndReason>;
}

/** Abre una conversación manos libres. */
export function startHandsFree(deps: HandsFreeDeps): HandsFreeSession {
  const wait = deps.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let active = true;
  let state: HandsFreeState = "idle";
  let resolveDone: (r: HandsFreeEndReason) => void = () => {};
  const done = new Promise<HandsFreeEndReason>((r) => {
    resolveDone = r;
  });
  activeCount++;
  deps.keepAwake(true);

  const setState = (s: HandsFreeState) => {
    state = s;
    if (active) deps.onState(s);
  };

  const finish = (reason: HandsFreeEndReason) => {
    if (!active) return;
    const was = state;
    active = false;
    activeCount = Math.max(0, activeCount - 1);
    if (was === "listening") void deps.cancelListen().catch(() => {}); // silencio-justificado: cortar una escucha que ya acabó no tiene nada que avisar
    if (was === "speaking") deps.stopSpeaking();
    // H-8: solo el botón «Terminar» corta la respuesta en curso. Al pasar a
    // segundo plano o al salir del chat la respuesta sigue, como en el
    // envío normal (docs/ADAPTIVE_ROUTING.md: no se cancela al salir).
    if (was === "thinking" && reason === "user") deps.stopThinking?.();
    deps.keepAwake(false);
    state = "idle";
    deps.onState("idle");
    deps.onEnd?.(reason);
    resolveDone(reason);
  };

  /** Dice un aviso y luego cierra (si nadie cerró antes). */
  const sayAndFinish = async (reason: HandsFreeEndReason, notice: HandsFreeNotice, before = "") => {
    setState("speaking");
    if (before.trim()) await deps.speak(before);
    if (active) await deps.speak(deps.notice(notice));
    finish(reason);
  };

  const loop = async () => {
    let misses = 0;
    let failures = 0;
    while (active) {
      await deps.prepareToListen?.().catch(() => {}); // silencio-justificado: si no se puede soltar memoria, el dictado elige motor como siempre
      if (!active) return;
      setState("listening");
      let micDenied = false;
      let listenFailed = false;
      let languageMissing: HandsFreeNotice | null = null;
      const text = await deps.listen((e) => {
        if (e.type === "error" && e.code === "E_PERMISSION_DENIED") micDenied = true;
        // 0.1.157: el reconocedor no tiene el idioma. Volver a escuchar no lo arregla.
        else if (e.type === "error" && dictationProblem(e.code) === "language") {
          languageMissing =
            e.whisperHeld === "memory"
              ? "languageMissingMemory"
              : e.whisperHeld === "suspended"
                ? "languageMissingSuspended"
                : e.whisperHeld === "failed"
                  ? "languageMissingFailed"
                  : "languageMissing";
        }
        // V-2 (caza de errores de la casa, 2026-12-16): un error del
        // reconocedor (ocupado, audio) también resuelve null, igual que
        // el silencio, y contarlo como «nadie habló» cerraba la sesión
        // anunciando silencio aunque el usuario sí habló. El error se
        // cuenta aparte: dos seguidos cierran como fallo, no como
        // silencio, y uno suelto no gasta los silencios.
        else if (e.type === "error") listenFailed = true;
      });
      if (!active) return;
      if (micDenied) return sayAndFinish("micDenied", "micDenied");
      if (languageMissing) return sayAndFinish("failed", languageMissing);
      const said = (text ?? "").trim();
      if (!said && listenFailed) {
        failures++;
        // V-9: el cierre es por no poder ESCUCHAR, no por no poder
        // responder: el aviso lo dice («No pude responder» era el
        // del fallo de respuesta y no era lo que había pasado).
        if (failures >= HANDS_FREE_MAX_MISSES) return sayAndFinish("failed", "listenFailed");
        await wait(HANDS_FREE_GAP_MS);
        continue;
      }
      failures = 0;
      // V-11: «Gracias.» suelto cuenta como una escucha sin voz.
      if (!said || isCourtesyOnly(said)) {
        misses++;
        if (misses >= HANDS_FREE_MAX_MISSES) return sayAndFinish("silence", "silence");
        await wait(HANDS_FREE_GAP_MS);
        continue;
      }
      misses = 0;
      if (isStopPhrase(said)) return sayAndFinish("stopPhrase", "goodbye");
      setState("thinking");
      const turn = await deps.submit(said);
      if (!active) return;
      switch (turn.kind) {
        case "answer":
          setState("speaking");
          await deps.speak(turn.text);
          if (!active) return;
          break;
        case "needsTap":
          return sayAndFinish("needsTap", "needsTap", turn.text);
        case "stopped":
          return finish("stopped");
        case "failed":
        case "none":
          return sayAndFinish("failed", "failed");
      }
      await wait(HANDS_FREE_GAP_MS);
    }
  };

  void loop().catch(() => finish("failed"));

  return {
    end: (reason = "user") => finish(reason),
    isActive: () => active,
    done,
  };
}

/** Para las pruebas. */
export function __resetHandsFreeForTests(): void {
  activeCount = 0;
}
