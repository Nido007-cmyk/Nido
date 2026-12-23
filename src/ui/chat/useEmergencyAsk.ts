/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que se pregunta en la pestaña Emergencia sale ya. Hasta la 0.1.156 se
 * escribía en la caja del chat y había que tocar además «Enviar»: con alguien
 * atragantándose, ese toque sobra.
 *
 * Mientras no puede salir (NIDO contesta otra cosa, el micrófono sigue abierto o
 * los motores arrancan), la pregunta está escrita en la caja, a la vista, y sale
 * sola en cuanto puede. Si la persona la cambia, manda ella. Si el arranque falla, o
 * si pasan dos segundos sin poder salir, se abre la guía en el lector, que no necesita
 * motores; la pregunta sin guía se queda en la caja. Lo que hubiera escrito antes
 * vuelve a la caja al salir.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Segment } from "../../agent/input/provenance";

/** Lo escrito en la caja y de dónde vino cada trozo. */
export interface Draft {
  text: string;
  segments: Segment[];
}

export interface EmergencyAskOptions {
  ready: boolean;
  /** NIDO contesta otra cosa o el dictado sigue abierto: ahora no entra ningún envío. */
  busy: boolean;
  /** El arranque falló y no hay envío hasta que la persona reintente. */
  failed: boolean;
  /** Corta la respuesta en curso y espera a que se asiente. */
  stop: () => Promise<void>;
  box: { read: () => Draft; write: (draft: Draft) => void };
  send: (question: string, guideKey: string | undefined, draft: Draft) => void;
  /** Abre la guía en el lector; falso si no pudo. */
  openGuide: (guideKey: string) => Promise<boolean>;
}

/** Lo más que una guía espera a que NIDO suelte lo que hacía. */
export const GUIDE_PATIENCE_MS = 2000;

const asTyped = (text: string): Draft => ({ text, segments: text ? [{ text, source: "typed" }] : [] });

export function useEmergencyAsk(options: EmergencyAskOptions): (question: string, guideKey?: string) => void {
  const { ready, busy, failed } = options;
  const [waiting, setWaiting] = useState<{ question: string; guideKey?: string; draft: Draft } | null>(null);
  const waitingRef = useRef(waiting);
  waitingRef.current = waiting;
  const o = useRef(options);
  o.current = options;

  useEffect(() => {
    if (!waiting) return;
    const { question, guideKey, draft } = waiting;
    if (failed && !ready) {
      setWaiting(null);
      if (!guideKey) return;
      o.current.box.write(draft);
      void o.current.openGuide(guideKey);
      return;
    }
    if (!ready || busy) return;
    setWaiting(null);
    if (o.current.box.read().text === question) o.current.send(question, guideKey, draft);
  }, [waiting, ready, busy, failed]);

  useEffect(() => {
    if (!waiting?.guideKey || (ready && !busy)) return;
    const { question, guideKey, draft } = waiting;
    const timer = setTimeout(() => {
      if (o.current.box.read().text !== question) return;
      void o.current.openGuide(guideKey).then((opened) => {
        if (!opened || waitingRef.current !== waiting) return;
        setWaiting(null);
        o.current.box.write(draft);
      });
    }, GUIDE_PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [waiting, ready, busy]);

  return useCallback((question, guideKey) => {
    // Con dos toques seguidos, el borrador es el de antes del primero.
    const draft = waitingRef.current?.draft ?? o.current.box.read();
    o.current.box.write(asTyped(question));
    setWaiting({ question, guideKey, draft });
    o.current.stop().catch((e: unknown) => console.warn("[emergency] stop:", e instanceof Error ? e.message : String(e)));
  }, []);
}
