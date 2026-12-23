/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * source.ts — un valor que cambia muy a menudo, fuera del estado de la
 * pantalla (2026-12-21).
 *
 * La brújula habla hasta 20 veces por segundo. Como estado de la pantalla del
 * mapa, cada temblor de la aguja la repintaba entera: el mapa, la leyenda, la
 * lista de lugares y los paquetes. Aquí solo se repinta quien lee el valor.
 */
import { useSyncExternalStore } from "react";

export interface Source<T> {
  get(): T;
  subscribe(listener: () => void): () => void;
}

export interface WritableSource<T> extends Source<T> {
  set(value: T): void;
}

export function createSource<T>(initial: T): WritableSource<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next) {
      if (Object.is(next, value)) return;
      value = next;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** Un valor sacado de otro. `from` recibe también el resultado anterior, para quien suaviza o retiene. */
export function derivedSource<A, B>(source: Source<A>, from: (value: A, previous: B | null) => B): Source<B> {
  let last: { input: A; output: B } | null = null;
  return {
    get() {
      const input = source.get();
      if (!last || !Object.is(last.input, input)) last = { input, output: from(input, last ? last.output : null) };
      return last.output;
    },
    subscribe: source.subscribe,
  };
}

/** El valor de ahora; repinta a quien lo lee cuando cambia. */
export function useSource<T>(source: Source<T>): T {
  return useSyncExternalStore(source.subscribe, source.get, source.get);
}
