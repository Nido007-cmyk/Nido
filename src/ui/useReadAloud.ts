/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «Escuchar» en una pantalla de lectura: tocar lee, tocar otra vez para, y
 * salir de la pantalla también para. La voz se carga al pedirla: abrir una
 * guía no toca ningún motor.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export function useReadAloud(): { reading: boolean; toggle: (text: string) => void; stop: () => void } {
  const [reading, setReading] = useState(false);
  // La lectura en curso; una nueva o un «parar» dejan sin efecto la anterior.
  const turn = useRef(0);
  const count = useRef(0);
  const stop = useCallback(() => {
    if (turn.current === 0) return;
    turn.current = 0;
    setReading(false);
    void import("../voice/tts").then(({ stopSpeaking }) => stopSpeaking());
  }, []);
  const toggle = useCallback(
    (text: string) => {
      if (turn.current !== 0) return stop();
      const mine = ++count.current;
      const done = () => {
        if (turn.current !== mine) return;
        turn.current = 0;
        setReading(false);
      };
      turn.current = mine;
      setReading(true);
      void import("../voice/tts")
        .then(({ speakAloud }) => (turn.current === mine ? speakAloud(text, done) : undefined))
        .catch(done);
    },
    [stop],
  );
  useEffect(() => stop, [stop]);
  return { reading, toggle, stop };
}
