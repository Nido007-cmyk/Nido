/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «Escuchar» en una pantalla de lectura: tocar lee, tocar otra vez para, y
 * salir de la pantalla también para.
 *
 * La voz la pone App (provideReadingVoice) y se carga al tocar «Escuchar». El
 * lector no la importa: abrir una guía no puede alcanzar ningún motor
 * (guideLibraryImportGraph.test.ts).
 */
import { useCallback, useEffect, useRef, useState } from "react";

export interface ReadingVoice {
  speakAloud(text: string, onEnd: () => void): Promise<void>;
  stopSpeaking(): void;
}

let loadVoice: (() => Promise<ReadingVoice>) | null = null;

export function provideReadingVoice(load: () => Promise<ReadingVoice>): void {
  loadVoice = load;
}

export function useReadAloud(): { reading: boolean; toggle: (text: string) => void; stop: () => void } {
  const [reading, setReading] = useState(false);
  // La lectura en curso; una nueva o un «parar» dejan sin efecto la anterior.
  const turn = useRef(0);
  const count = useRef(0);
  const stop = useCallback(() => {
    if (turn.current === 0) return;
    turn.current = 0;
    setReading(false);
    void loadVoice?.().then((v) => v.stopSpeaking());
  }, []);
  const toggle = useCallback(
    (text: string) => {
      if (turn.current !== 0) return stop();
      if (!loadVoice) return;
      const mine = ++count.current;
      const done = () => {
        if (turn.current !== mine) return;
        turn.current = 0;
        setReading(false);
      };
      turn.current = mine;
      setReading(true);
      loadVoice()
        .then((v) => (turn.current === mine ? v.speakAloud(text, done) : undefined))
        .catch(done);
    },
    [stop],
  );
  useEffect(() => stop, [stop]);
  return { reading, toggle, stop };
}
