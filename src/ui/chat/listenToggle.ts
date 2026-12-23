/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «Escuchar» en las respuestas del chat: tocar lee, tocar otra vez para.
 *
 * VN-18 (auditoría del 23 dic): cada lectura lleva su número. Antes el fin
 * de una lectura borraba el «leyendo» comparando solo el id del mensaje:
 * con «Escuchar», «parar» y «Escuchar» rápido en la misma respuesta, el fin
 * tardío de la primera (la voz NIDO aún la preparaba) apagaba el estado de
 * la segunda, y el botón volvía a «Escuchar» con la voz sonando. Ahora cada
 * fin solo borra su propia lectura, como hace useReadAloud con `turn`.
 */
export interface ListenToggleIO {
  /** Lee `text` y llama a `onEnd` una vez, al acabar, parar o fallar. */
  speak(text: string, onEnd: () => void): void;
  stop(): void;
  /** La respuesta que se está leyendo (o ninguna), para pintar los botones. */
  onChange(id: string | null): void;
}

export interface ListenToggle {
  toggle(id: string, text: string): void;
  /** La respuesta que se lee ahora, o null. */
  current(): string | null;
}

export function createListenToggle(io: ListenToggleIO): ListenToggle {
  let reading: { id: string; turn: number } | null = null;
  let turns = 0;
  const set = (next: { id: string; turn: number } | null) => {
    reading = next;
    io.onChange(next?.id ?? null);
  };
  return {
    toggle(id, text) {
      if (reading?.id === id) {
        set(null);
        io.stop();
        return;
      }
      const mine = { id, turn: ++turns };
      set(mine);
      io.speak(text, () => {
        if (reading === mine) set(null);
      });
    },
    current: () => reading?.id ?? null,
  };
}
