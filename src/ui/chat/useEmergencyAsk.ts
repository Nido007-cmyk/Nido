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
 * Si NIDO estaba contestando otra cosa, se corta y se espera a que se asiente. Si
 * los motores aún están arrancando, la pregunta espera y sale en cuanto pueda.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export interface EmergencyAskOptions {
  ready: boolean;
  generating: boolean;
  /** Corta la respuesta en curso y espera a que se asiente. */
  stop: () => Promise<void>;
  send: (question: string, guideKey?: string) => void;
}

export function useEmergencyAsk({ ready, generating, stop, send }: EmergencyAskOptions): (question: string, guideKey?: string) => void {
  const [waiting, setWaiting] = useState<{ question: string; guideKey?: string } | null>(null);
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    if (!waiting || generating || !ready) return;
    setWaiting(null);
    sendRef.current(waiting.question, waiting.guideKey);
  }, [waiting, generating, ready]);
  return useCallback(
    (question, guideKey) => {
      setWaiting({ question, guideKey });
      stop().catch((e: unknown) => console.warn("[emergency] stop:", e instanceof Error ? e.message : String(e)));
    },
    [stop],
  );
}
