/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Modo conversación (manos libres) en el chat: une el bucle puro de
 * src/voice/handsFree.ts con las piezas de verdad (dictado, lectura en voz
 * alta, pantalla encendida, memoria) y con el envío del chat.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, PermissionsAndroid, Platform } from "react-native";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import {
  startHandsFree,
  type HandsFreeEndReason,
  type HandsFreeSession,
  type HandsFreeState,
  type HandsFreeTurn,
} from "../../voice/handsFree";
import { cancelListening, startListening } from "../../voice/VoiceInput";
import { speakAloud, speakGeneration, stopSpeaking, whenSpeechIdle } from "../../voice/tts";

export const HANDS_FREE_KEEP_AWAKE_TAG = "nido-hands-free";

/**
 * Antes de cada escucha: si Whisper está descargado pero no cabe en la
 * memoria de ahora, suelta la voz Kokoro (se vuelve a abrir al hablar), para
 * que el dictado use Whisper y no el reconocedor del teléfono.
 */
export async function makeRoomForListening(): Promise<void> {
  const { whisperModelPresent } = await import("../../voice/VoiceInput");
  if (!(await whisperModelPresent())) return;
  const { whisperAsset, whisperFitsNow } = await import("../../voice/whisperDictation");
  const { readRamSnapshot } = await import("../../inference/ramBudget");
  const asset = whisperAsset();
  if (!asset || whisperFitsNow(readRamSnapshot(), asset.sizeBytes)) return;
  const { kokoroEngine } = await import("../../voice/kokoro/engine");
  await kokoroEngine.unload();
}

/**
 * Pasada como usuario (2026-12-16): el permiso de micrófono se pide ANTES
 * de abrir la conversación. El diálogo del permiso es otra actividad de
 * Android y React Native la cuenta como segundo plano (AppState
 * «background»), así que pedirlo con la conversación ya abierta la
 * cerraba en el acto la primera vez que alguien la usaba. Fuera de
 * Android no hay nada que pedir aquí: el dictado lo resuelve.
 */
/** V-8: «never» es el never_ask_again de Android: el diálogo ya no sale y solo los Ajustes lo arreglan. */
export type MicPermission = "granted" | "denied" | "never";

export async function ensureMicPermission(): Promise<MicPermission> {
  if (Platform.OS !== "android") return "granted";
  const MIC = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
  try {
    if (await PermissionsAndroid.check(MIC)) return "granted";
    const r = await PermissionsAndroid.request(MIC);
    if (r === PermissionsAndroid.RESULTS.GRANTED) return "granted";
    return r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? "never" : "denied";
  } catch (e) {
    console.warn(`[hands-free] no se pudo pedir el permiso de micrófono: ${e instanceof Error ? e.message : String(e)}`);
    return "denied";
  }
}

export interface UseHandsFreeOptions {
  /** Envía lo dicho como un mensaje dictado y resuelve con cómo acabó el turno. */
  submit: (text: string) => Promise<HandsFreeTurn>;
  /** El dictado ocupa el micrófono y la memoria: el envío normal espera. */
  setDictating: (busy: boolean) => void;
  /** Texto de un aviso hablado, ya traducido. */
  notice: (key: string) => string;
}

export function useHandsFree({ submit, setDictating, notice }: UseHandsFreeOptions) {
  const [state, setState] = useState<HandsFreeState>("idle");
  const sessionRef = useRef<HandsFreeSession | null>(null);
  // Las piezas cambian con cada render; el bucle siempre usa las últimas.
  const submitRef = useRef(submit);
  const noticeRef = useRef(notice);
  submitRef.current = submit;
  noticeRef.current = notice;

  const end = useCallback((reason: HandsFreeEndReason = "user") => {
    sessionRef.current?.end(reason);
  }, []);

  const starting = useRef(false);
  const start = useCallback(() => {
    if (sessionRef.current?.isActive() || starting.current) return;
    starting.current = true;
    void ensureMicPermission()
      .then((result) => {
        if (result === "granted") begin();
        // Sin permiso no se abre nada: se dice por qué, como lo diría
        // el modo. V-8: si el sistema ya no muestra el diálogo
        // (never_ask_again), el aviso dice dónde activarlo.
        else if (result === "never") void speakAloud(noticeRef.current("chatScreen.handsFree.notice.micDeniedSettings"));
        else void speakAloud(noticeRef.current("chatScreen.handsFree.notice.micDenied"));
      })
      .finally(() => {
        starting.current = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setDictating]);

  const begin = () => {
    if (sessionRef.current?.isActive()) return;
    const session = startHandsFree({
      listen: async (onEvent) => {
        setDictating(true);
        try {
          return await startListening(onEvent, { handsFree: true });
        } finally {
          setDictating(false);
        }
      },
      cancelListen: cancelListening,
      submit: (text) => submitRef.current(text),
      speak: async (text) => {
        // V-3: si otra lectura corta la del bucle (su onEnd salta
        // igual al pararse el motor), la escucha no se abre hasta
        // que esa otra lectura acabe: antes el bucle daba su
        // lectura por terminada y escuchaba con la otra sonando.
        let cutByNewer = false;
        await new Promise<void>((resolve) => {
          const gen0 = speakGeneration();
          void speakAloud(text, () => {
            cutByNewer = speakGeneration() > gen0;
            resolve();
          });
        });
        if (cutByNewer) await whenSpeechIdle();
      },
      stopSpeaking,
      notice: (key) => noticeRef.current(`chatScreen.handsFree.notice.${key}`),
      prepareToListen: makeRoomForListening,
      keepAwake: (on) => {
        if (on) void activateKeepAwakeAsync(HANDS_FREE_KEEP_AWAKE_TAG).catch(() => {}); // silencio-justificado: sin bloqueo de pantalla el modo sigue; solo puede apagarse la pantalla
        else void Promise.resolve(deactivateKeepAwake(HANDS_FREE_KEEP_AWAKE_TAG)).catch(() => {}); // silencio-justificado: soltar un bloqueo que no estaba no tiene nada que avisar
      },
      onState: setState,
      onEnd: () => {
        if (sessionRef.current === session) sessionRef.current = null;
      },
    });
    sessionRef.current = session;
  };

  // En segundo plano no se escucha: el micrófono es de quien está delante.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") sessionRef.current?.end("background");
    });
    return () => {
      sub?.remove();
      sessionRef.current?.end("unmount");
    };
  }, []);

  return { state, start, end };
}
